/**
 * MilkSec API · 共享后端（Cloudflare Worker / Pages Functions）
 *
 * 路由（同源 /api/*）：
 *   POST /api/register   创建成员账号并建立服务端会话
 *   POST /api/login      校验账号密码并建立服务端会话
 *   POST /api/logout     注销当前会话
 *   GET  /api/me         返回当前登录成员（含身份）
 *   POST /api/report     以当前登录成员身份提交举报
 *   POST /api/profile    修改当前成员的昵称
 *   POST /api/avatar     上传头像到 Storage 的公开 images bucket 并保存地址
 *
 * 运行时环境变量（由 createApiHandler(env) 注入）：
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * 数据库 access 只通过 service_role 进行；账号密码按项目要求明文保存在
 * 数据库的 public.accounts 中，由 create_member_account / authenticate_member
 * 两个仅服务端可调用的 RPC 写入与校验。
 *
 * 同时兼容两种 Supabase 服务端密钥：
 *   - 旧版 service_role JWT（eyJ...）：同时放在 apikey 和 Authorization: Bearer；
 *   - 新版 Secret key（sb_secret_...）：它不是 JWT，只能放在 apikey 头，
 *     放进 Authorization: Bearer 会被 Supabase 当成无效 JWT 返回 401。
 * 浏览器永远拿不到 Supabase 地址或密钥。
 */

import { createHash, randomBytes } from "node:crypto";
import { compressAvatarImage } from "./avatar-image.mjs";

const SESSION_COOKIE = "milksec_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12;
const MAX_BODY_BYTES = 16 * 1024;
const AVATAR_BUCKET = "images";
const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_HASH_RE = /^[0-9a-f]{64}$/;
const RPC_NAME_RE = /^[a-z_][a-z0-9_]*$/;
const ACCOUNT_SELECT = "id,uid,username,display_name,avatar_url,bio,banned_until,created_at,last_login_at";
const REPORT_STATUS_LABELS = {
  0: "未处理",
  1: "处理中",
  2: "处理完毕",
  3: "驳回",
};
const DEFAULT_HANDLER = "Server Console Forcely";
const AVATAR_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const ROLE_DEFINITIONS = [
  { level: 0, key: "guest", label: "游客" },
  { level: 1, key: "member", label: "成员" },
  { level: 2, key: "helper", label: "帮助员" },
  { level: 3, key: "admin", label: "管理员" },
  { level: 4, key: "hadmin", label: "高管" },
  { level: 5, key: "madmin", label: "主管" },
];
const ROLE_ALIASES = new Map([
  ["游客", 0], ["guest", 0], ["0", 0],
  ["成员", 1], ["member", 1], ["1", 1],
  ["helper", 2], ["帮助员", 2], ["2", 2],
  ["admin", 3], ["管理员", 3], ["3", 3],
  ["hadmin", 4], ["高管", 4], ["4", 4],
  ["madmin", 5], ["主管", 5], ["5", 5],
]);
const CDK_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Worker / Pages Functions 通过 createApiHandler(env) 注入；直接调用时回退 process.env（本地测试）。
let runtimeEnv = null;
let memberSessionRpcUnavailable = false;

const MESSAGES = {
  service: "服务暂时不可用，请稍后重试。",
  internal: "服务出了点问题，请稍后重试。",
  badRequest: "请求格式不正确。",
  unauthenticated: "登录已过期，请重新登录。",
  invalidCredentials: "账号或密码不正确，再检查一下。",
};

class ApiError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code || "REQUEST_FAILED";
  }
}

export const config = { path: "/api/*" };

/* -------------------------------------------------------------------------- */
/* HTTP helpers                                                               */
/* -------------------------------------------------------------------------- */

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

function requestProtocol(request) {
  const forwarded = request.headers.get("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim().toLowerCase();
  return new URL(request.url).protocol.replace(":", "").toLowerCase();
}

function requestOrigin(request) {
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (host) return `${requestProtocol(request)}://${host}`;
  return new URL(request.url).origin;
}

const FINOS_PUBLIC_ORIGINS = [
  "https://finos.milksec.top",
  "https://finos.t03123043372.workers.dev",
];

function publicCorsHeaders(request) {
  const origin = request.headers.get("origin");
  if (!origin || !FINOS_PUBLIC_ORIGINS.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Accept",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

// FinOS 作为 MilkSec 子站，需要读取当前登录成员并在子站内退出。
// 只对白名单源站开放这两个会话接口的带凭据 CORS，其他接口不开放。
const FINOS_SESSION_CORS_ROUTES = {
  me: "GET, HEAD, OPTIONS",
  logout: "POST, OPTIONS",
};

function finosRequestOrigin(request) {
  const origin = request.headers.get("origin");
  return origin && FINOS_PUBLIC_ORIGINS.includes(origin) ? origin : null;
}

function sessionCorsHeaders(request, methods) {
  const origin = finosRequestOrigin(request);
  if (!origin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Accept, Content-Type",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function mergeResponseHeaders(response, extraHeaders) {
  if (!extraHeaders || !Object.keys(extraHeaders).length) return response;
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(extraHeaders)) {
    headers.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function assertSameOrigin(request, allowedOrigins) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  let parsed;
  try {
    parsed = new URL(origin).origin;
  } catch (_) {
    throw new ApiError(403, "请求来源不受信任。", "FORBIDDEN");
  }
  const allowed = Array.isArray(allowedOrigins) && allowedOrigins.includes(parsed);
  if (parsed !== requestOrigin(request) && !allowed) {
    throw new ApiError(403, "请求来源不受信任。", "FORBIDDEN");
  }
}

function parseCookies(request) {
  const raw = request.headers.get("cookie") || "";
  const cookies = {};
  for (const part of raw.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      cookies[name] = decodeURIComponent(value);
    } catch (_) {
      cookies[name] = value;
    }
  }
  return cookies;
}

function sessionCookie(request, value, maxAge) {
  const secure = requestProtocol(request) === "https";
  const parts = [
    `${SESSION_COOKIE}=${value}`,
    "Path=/",
    "HttpOnly",
    // FinOS 子站可能位于不同源站：HTTPS 下允许跨站携带 Cookie，HTTP 本地开发回退 Lax。
    `SameSite=${secure ? "None" : "Lax"}`,
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) {
    throw new ApiError(413, "请求内容过大。", "PAYLOAD_TOO_LARGE");
  }
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_BODY_BYTES) {
    throw new ApiError(413, "请求内容过大。", "PAYLOAD_TOO_LARGE");
  }
  if (!text) return {};
  let data;
  try {
    data = JSON.parse(text);
  } catch (_) {
    throw new ApiError(400, MESSAGES.badRequest, "BAD_REQUEST");
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ApiError(400, MESSAGES.badRequest, "BAD_REQUEST");
  }
  return data;
}

async function readBinary(request, limit, tooLargeMessage) {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > limit) {
    throw new ApiError(413, tooLargeMessage, "PAYLOAD_TOO_LARGE");
  }
  let buffer;
  try {
    buffer = Buffer.from(await request.arrayBuffer());
  } catch (_) {
    throw new ApiError(400, MESSAGES.badRequest, "BAD_REQUEST");
  }
  if (!buffer.length) throw new ApiError(400, "没有收到图片文件。", "VALIDATION");
  if (buffer.length > limit) throw new ApiError(413, tooLargeMessage, "PAYLOAD_TOO_LARGE");
  return buffer;
}

/* -------------------------------------------------------------------------- */
/* Supabase REST helpers (service_role, server-side only)                     */
/* -------------------------------------------------------------------------- */

function supabaseConfig() {
  const source = runtimeEnv || process.env;
  const url = String((source && source.SUPABASE_URL) || "").trim().replace(/\/+$/, "");
  const key = String(
    (source && (source.SUPABASE_SERVICE_ROLE_KEY || source.SERVICE_KEY)) || ""
  ).trim();
  if (!url || !key) {
    console.error("[MilkSec API] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY / SERVICE_KEY");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  return { url, key };
}

function serviceHeaders(key, extra) {
  // 新版 sb_secret_... 不是 JWT，只能通过 apikey 头传递；旧版 eyJ... JWT 才额外加 Bearer。
  const isLegacyJwt = key.startsWith("eyJ") && key.split(".").length === 3;
  return {
    apikey: key,
    Accept: "application/json",
    ...(isLegacyJwt ? { Authorization: `Bearer ${key}` } : {}),
    ...(extra || {}),
  };
}

async function rest(path, options = {}) {
  const { url, key } = supabaseConfig();
  const method = options.method || "GET";
  const headers = serviceHeaders(key, {
    ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  });

  let response;
  try {
    response = await fetch(`${url}/rest/v1/${path}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch (cause) {
    console.error("[MilkSec API] Database request failed:", cause && cause.message ? cause.message : cause);
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (_) {
      data = null;
    }
  }
  return { ok: response.ok, status: response.status, data };
}

function must(result, label) {
  if (result.ok) return result.data;
  const detail =
    result.data && typeof result.data === "object"
      ? [result.data.code, result.data.message].filter(Boolean).join(": ")
      : "";
  console.error(`[MilkSec API] ${label} failed (${result.status})${detail ? `: ${detail}` : ""}`);
  throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
}

function rpc(name, body) {
  if (!RPC_NAME_RE.test(name)) {
    console.error(`[MilkSec API] Invalid RPC name: ${name}`);
    throw new ApiError(400, MESSAGES.badRequest, "BAD_REQUEST");
  }
  return rest(`rpc/${name}`, { method: "POST", body });
}

/* -------------------------------------------------------------------------- */
/* Domain helpers                                                             */
/* -------------------------------------------------------------------------- */

// 严格编码 PostgREST 过滤值，避免 &、=、括号等改变查询结构。
function encodeFilterValue(value) {
  return encodeURIComponent(String(value)).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeLikeValue(value) {
  return `*${encodeFilterValue(value)}*`;
}

function requireUuid(value, label) {
  const id = String(value || "");
  if (!UUID_RE.test(id)) {
    console.error(`[MilkSec API] Invalid UUID for ${label}`);
    throw new ApiError(400, MESSAGES.badRequest, "BAD_REQUEST");
  }
  return id;
}

function reportStatusFromRow(row) {
  const status = Number(row && row.status);
  return Number.isInteger(status) && status >= 0 && status <= 3 ? status : 0;
}

function reportFromRow(row) {
  const status = reportStatusFromRow(row);
  const hasHandler = status === 1 || status === 2 || status === 3;
  const finalized = status === 2 || status === 3;
  return {
    id: String(row.id),
    reportedId: row.reported_id == null ? "" : String(row.reported_id),
    details: row.details ? String(row.details) : "",
    status,
    statusLabel: REPORT_STATUS_LABELS[status],
    handler: hasHandler
      ? (row.handler && String(row.handler).trim()) || DEFAULT_HANDLER
      : "",
    result: finalized && row.result ? String(row.result) : "",
    createdAt: row.created_at || null,
  };
}

function parseRoleLevel(value) {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value >= 0 && value <= 5 ? value : 0;
  }
  const raw = String(value == null ? "" : value).trim().toLowerCase();
  if (/^[0-5]$/.test(raw)) return Number(raw);
  return ROLE_ALIASES.has(raw) ? ROLE_ALIASES.get(raw) : 0;
}

function roleDefinition(value) {
  return ROLE_DEFINITIONS[parseRoleLevel(value)];
}

function roleFromRow(row) {
  return roleDefinition(row && row.role).label;
}

function roleLevelFromRow(row) {
  return parseRoleLevel(row && row.role);
}

function activeBanUntil(row) {
  const raw = row && row.banned_until;
  if (!raw) return null;
  const timestamp = Date.parse(raw);
  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) return null;
  return new Date(timestamp).toISOString();
}

function isBannedRow(row) {
  return Boolean(activeBanUntil(row));
}

function banMessageForRow(row) {
  const until = activeBanUntil(row);
  return until
    ? `账号已被封禁，解封时间：${until.slice(0, 16).replace("T", " ")} UTC。`
    : "账号已被封禁。";
}

function displayNameFromRow(row) {
  const username = row && row.username != null ? String(row.username) : "";
  const raw = row && typeof row.display_name === "string" ? row.display_name.trim() : "";
  return raw || username;
}

function userFromRow(row, role) {
  const info = roleDefinition(role);
  return {
    id: String(row.id),
    uid: row.uid == null ? null : String(row.uid),
    username: String(row.username),
    displayName: displayNameFromRow(row),
    avatarUrl: avatarUrlFromRow(row),
    bio: row.bio ? String(row.bio) : "",
    role: info.label,
    roleLevel: info.level,
    roleKey: info.key,
    isAdmin: info.level >= 3,
    canCreateCdk: info.level >= 3,
    createdAt: row.created_at || null,
    lastLoginAt: row.last_login_at || row.created_at || null,
  };
}

async function loadAccountById(accountId) {
  const id = requireUuid(accountId, "account lookup");
  const result = await rest(
    `accounts?id=eq.${encodeFilterValue(id)}&select=${ACCOUNT_SELECT}&limit=1`
  );
  const rows = must(result, "read account");
  const account = Array.isArray(rows) ? rows[0] : null;
  if (!account) {
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  return account;
}

function avatarUrlFromRow(row) {
  const raw = row && typeof row.avatar_url === "string" ? row.avatar_url.trim() : "";
  return /^https?:\/\//i.test(raw) ? raw : null;
}

function imageSignatureMatches(bytes, contentType) {
  const starts = (signature, offset = 0) =>
    bytes.length >= offset + signature.length &&
    signature.every((value, index) => bytes[offset + index] === value);
  if (contentType === "image/jpeg") return starts([0xff, 0xd8, 0xff]);
  if (contentType === "image/png") {
    return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  }
  if (contentType === "image/gif") return starts([0x47, 0x49, 0x46, 0x38]);
  if (contentType === "image/webp") {
    return starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8);
  }
  if (contentType === "image/avif") {
    if (!starts([0x66, 0x74, 0x79, 0x70], 4)) return false;
    const brand = bytes.subarray(8, 12).toString("ascii");
    return brand === "avif" || brand === "avis";
  }
  return false;
}

async function loadRole(userId) {
  const safeUserId = requireUuid(userId, "role lookup");
  const result = await rest(
    `user_roles?user_id=eq.${encodeFilterValue(safeUserId)}&select=role&limit=1`
  );
  const rows = must(result, "read role");
  return roleLevelFromRow(Array.isArray(rows) ? rows[0] : null);
}

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const result = await rest("sessions", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: [{ token_hash: hashToken(token), user_id: userId, expires_at: expiresAt }],
  });
  must(result, "create session");
  return token;
}

async function deleteSessionByToken(token) {
  if (!token) return;
  const result = await rest(
    `sessions?token_hash=eq.${encodeFilterValue(hashToken(token))}`,
    { method: "DELETE", headers: { Prefer: "return=minimal" } }
  );
  must(result, "delete session");
}

function sessionExpired(session, createdAtValue) {
  const createdAt = Date.parse(createdAtValue || "");
  const expiredByAge =
    !Number.isFinite(createdAt) || Date.now() - createdAt >= SESSION_TTL_SECONDS * 1000;
  return !session.expires_at || Date.parse(session.expires_at) <= Date.now() || expiredByAge;
}

async function deleteSessionByHash(hash) {
  if (!SESSION_HASH_RE.test(String(hash || ""))) return;
  await rest(`sessions?token_hash=eq.${encodeFilterValue(hash)}`, {
    method: "DELETE",
    headers: { Prefer: "return=minimal" },
  }).catch(() => {});
}

async function getSessionUser(request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token || token.length > 200) return { user: null, token: null };

  const hash = hashToken(token);
  if (!SESSION_HASH_RE.test(hash)) return { user: null, token };

  // 新版一次查询：会话、账号、身份一次返回；SQL 未升级时自动回退到旧查询。
  if (!memberSessionRpcUnavailable) {
    const fast = await rpc("get_member_session", { p_token_hash: hash });
    if (fast.ok) {
      const rows = Array.isArray(fast.data) ? fast.data : [];
      const row = rows[0];
      if (!row) return { user: null, token };
      if (sessionExpired(row, row.session_created_at)) {
        await deleteSessionByHash(hash);
        return { user: null, token };
      }
      if (isBannedRow(row)) {
        await deleteSessionByHash(hash);
        return { user: null, token };
      }
      return { user: userFromRow(row, row.role), token };
    }
    const code = fast.data && fast.data.code;
    if (fast.status === 404 || fast.status === 400 || code === "PGRST202") {
      memberSessionRpcUnavailable = true;
    } else {
      must(fast, "read member session");
    }
  }

  const sessionResult = await rest(
    `sessions?token_hash=eq.${encodeFilterValue(hash)}&select=user_id,created_at,expires_at&limit=1`
  );
  const sessions = must(sessionResult, "read session");
  const session = Array.isArray(sessions) ? sessions[0] : null;
  if (!session) return { user: null, token };

  if (sessionExpired(session, session.created_at)) {
    await deleteSessionByHash(hash);
    return { user: null, token };
  }

  const sessionUserId = requireUuid(session.user_id, "session user_id");
  const [accountResult, role] = await Promise.all([
    rest(
      `accounts?id=eq.${encodeFilterValue(sessionUserId)}&select=${ACCOUNT_SELECT}&limit=1`
    ),
    loadRole(sessionUserId),
  ]);
  const accounts = must(accountResult, "read account");
  const account = Array.isArray(accounts) ? accounts[0] : null;
  if (!account) {
    await deleteSessionByHash(hash);
    return { user: null, token };
  }
  if (isBannedRow(account)) {
    await deleteSessionByHash(hash);
    return { user: null, token };
  }

  return { user: userFromRow(account, role), token };
}

function validateCredentials(input, mode) {
  const username = typeof input.username === "string" ? input.username.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";

  if ([...username].length < 3 || [...username].length > 24) {
    throw new ApiError(400, "账号长度需要在 3–24 位之间。", "VALIDATION");
  }
  if (/\s/u.test(username)) {
    throw new ApiError(400, "账号里不能有空格。", "VALIDATION");
  }
  if (mode === "register") {
    if ([...password].length < 6 || [...password].length > 64) {
      throw new ApiError(400, "密码长度需要在 6–64 位之间。", "VALIDATION");
    }
  } else if (!password) {
    throw new ApiError(400, "密码还没填。", "VALIDATION");
  }
  if (password.length > 128) {
    throw new ApiError(400, "密码长度超出限制。", "VALIDATION");
  }
  return { username, password };
}

/* -------------------------------------------------------------------------- */
/* Routes                                                                     */
/* -------------------------------------------------------------------------- */

async function register(request) {
  const rawInput = await readJson(request);
  const input = validateCredentials(rawInput, "register");
  let displayName = null;
  if (rawInput.displayName !== undefined && rawInput.displayName !== null) {
    if (typeof rawInput.displayName !== "string") {
      throw new ApiError(400, "昵称格式不正确。", "VALIDATION");
    }
    const cleaned = Array.from(
      rawInput.displayName
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .replace(/\s+/g, " ")
        .trim()
    );
    if (cleaned.length > 24) {
      throw new ApiError(400, "昵称不能超过 24 个字符。", "VALIDATION");
    }
    displayName = cleaned.join("") || null;
  }
  const result = await rpc("create_member_account", {
    p_username: input.username,
    p_password: input.password,
  });

  if (!result.ok) {
    const dbCode = result.data && result.data.code;
    const dbMessage = result.data && result.data.message;
    if (dbCode === "P0001") {
      const message = String(dbMessage || "提交的内容不符合要求，请检查后再试。");
      const duplicate = message.includes("已经被注册");
      throw new ApiError(duplicate ? 409 : 400, message, duplicate ? "CONFLICT" : "VALIDATION");
    }
    must(result, "create member account");
  }

  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row || !row.id || !row.username) {
    console.error("[MilkSec API] create_member_account returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }

  let account = await loadAccountById(row.id);
  if (displayName) {
    const patchResult = await rest(
      `accounts?id=eq.${encodeFilterValue(account.id)}&select=${ACCOUNT_SELECT}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: { display_name: displayName },
      }
    );
    const patchedRows = must(patchResult, "update registration display name");
    const patched = Array.isArray(patchedRows) ? patchedRows[0] : null;
    if (patched && patched.id) account = patched;
  }
  const [token, role] = await Promise.all([
    createSession(account.id),
    loadRole(account.id),
  ]);
  return json(
    { user: userFromRow(account, role) },
    201,
    { "Set-Cookie": sessionCookie(request, token, SESSION_TTL_SECONDS) }
  );
}

async function login(request) {
  const input = validateCredentials(await readJson(request), "login");
  const result = await rpc("authenticate_member", {
    p_username: input.username,
    p_password: input.password,
  });
  if (!result.ok) must(result, "authenticate member");

  const rows = Array.isArray(result.data) ? result.data : [];
  if (rows.length === 0) {
    throw new ApiError(401, MESSAGES.invalidCredentials, "INVALID_CREDENTIALS");
  }

  const row = rows[0];
  if (!row || !row.id || !row.username) {
    console.error("[MilkSec API] authenticate_member returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }

  const account = await loadAccountById(row.id);
  if (isBannedRow(account)) {
    throw new ApiError(403, banMessageForRow(account), "ACCOUNT_BANNED");
  }
  const [token, role] = await Promise.all([
    createSession(account.id),
    loadRole(account.id),
  ]);
  return json(
    { user: userFromRow(account, role) },
    200,
    { "Set-Cookie": sessionCookie(request, token, SESSION_TTL_SECONDS) }
  );
}

async function logout(request) {
  const token = parseCookies(request)[SESSION_COOKIE] || null;
  await deleteSessionByToken(token);
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, "", 0) });
}

async function me(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }
  return json({ user }, 200);
}

async function report(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }

  const input = await readJson(request);
  const reportedId = typeof input.reportedId === "string" ? input.reportedId.trim() : "";
  const details = typeof input.details === "string" ? input.details.trim() : "";

  if (!reportedId) {
    throw new ApiError(400, "请选择被举报成员。", "VALIDATION");
  }
  if (!UUID_RE.test(reportedId)) {
    throw new ApiError(400, "被举报成员无效，请从搜索结果中选择。", "VALIDATION");
  }
  if ([...details].length > 300) {
    throw new ApiError(400, "举报详情不能超过 300 个字。", "VALIDATION");
  }

  const accountResult = await rest(
    `accounts?id=eq.${encodeFilterValue(reportedId)}&select=id&limit=1`
  );
  const accounts = must(accountResult, "verify reported account");
  if (!Array.isArray(accounts) || !accounts[0]) {
    throw new ApiError(400, "被举报成员不存在，请重新搜索选择。", "VALIDATION");
  }

  const result = await rest("reports", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: [{
      reporter_id: user.id,
      reporter_username: user.username,
      reported_id: reportedId,
      details,
    }],
  });
  const rows = must(result, "create report");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || !row.id) {
    console.error("[MilkSec API] create report returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }

  return json(
    {
      report: reportFromRow(row),
    },
    201
  );
}

async function reportStatus(request) {
  const requestUrl = new URL(request.url);
  const rawId = String(requestUrl.searchParams.get("id") || "").trim().replace(/^#/, "");
  if (!UUID_RE.test(rawId)) {
    throw new ApiError(400, "举报编号格式不正确。", "VALIDATION");
  }

  const result = await rest(
    `reports?id=eq.${encodeFilterValue(rawId)}&select=id,reported_id,details,status,handler,result,created_at&limit=1`
  );
  const rows = must(result, "read report status");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有查到这条举报记录。", "REPORT_NOT_FOUND");
  }
  return json({ report: reportFromRow(row) }, 200);
}

async function myReports(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }
  const userId = requireUuid(user.id, "my reports");
  const result = await rest(
    `reports?reporter_id=eq.${encodeFilterValue(userId)}&select=id,reported_id,details,status,handler,result,created_at&order=created_at.desc&limit=50`
  );
  const rows = must(result, "read my reports");
  const reports = (Array.isArray(rows) ? rows : []).map(reportFromRow);
  return json({ reports }, 200);
}

async function updateProfile(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }

  const input = await readJson(request);
  const hasName = typeof input.displayName === "string";
  const hasBio = typeof input.bio === "string";
  if (!hasName && !hasBio) {
    throw new ApiError(400, "昵称格式不正确。", "VALIDATION");
  }
  const patch = {};
  if (hasName) {
    const cleaned = Array.from(
      input.displayName.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim()
    );
    if (cleaned.length > 24) {
      throw new ApiError(400, "昵称不能超过 24 个字符。", "VALIDATION");
    }
    patch.display_name = cleaned.join("") || null;
  }
  if (hasBio) {
    const bio = input.bio
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim();
    if (Array.from(bio).length > 300) {
      throw new ApiError(400, "个人简介不能超过 300 个字。", "VALIDATION");
    }
    patch.bio = bio || null;
  }
  const userId = requireUuid(user.id, "profile update");

  const result = await rest(
    `accounts?id=eq.${encodeFilterValue(userId)}&select=${ACCOUNT_SELECT}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: patch,
    }
  );
  const rows = must(result, "update profile");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || !row.id) {
    console.error("[MilkSec API] update profile returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  return json({ user: userFromRow(row, user.roleLevel) }, 200);
}

function certificationFromRow(row) {
  return {
    id: row && row.id != null ? String(row.id) : "",
    label: row && row.label != null ? String(row.label) : "",
  };
}

async function loadCertifications(userId) {
  const safeUserId = requireUuid(userId, "certifications user");
  const result = await rest(
    `certifications?user_id=eq.${encodeFilterValue(safeUserId)}&select=id,label&order=created_at.asc`
  );
  if (!result.ok) {
    // 认证表迁移尚未执行时，公开主页仍可正常显示，只是没有认证标签。
    console.error(`[MilkSec API] read certifications failed (${result.status})`);
    return [];
  }
  const rows = Array.isArray(result.data) ? result.data : [];
  return rows.map(certificationFromRow);
}

function memberFromRow(row, role, certifications) {
  const info = roleDefinition(role);
  return {
    uid: row.uid == null ? null : String(row.uid),
    username: String(row.username),
    displayName: displayNameFromRow(row),
    avatarUrl: avatarUrlFromRow(row),
    bio: row.bio ? String(row.bio) : "",
    role: info.label,
    roleLevel: info.level,
    roleKey: info.key,
    createdAt: row.created_at || null,
    certifications: Array.isArray(certifications) ? certifications : [],
  };
}

async function memberProfile(request) {
  const requestUrl = new URL(request.url);
  const uid = String(requestUrl.searchParams.get("uid") || "").trim();
  if (!/^[1-9][0-9]{0,18}$/.test(uid)) {
    throw new ApiError(400, "成员 UID 格式不正确。", "VALIDATION");
  }
  const result = await rest(
    `accounts?uid=eq.${encodeFilterValue(uid)}&select=${ACCOUNT_SELECT}&limit=1`
  );
  const rows = must(result, "read member profile");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有找到这个成员主页。", "MEMBER_NOT_FOUND");
  }
  const role = await loadRole(row.id);
  const certifications = await loadCertifications(row.id);
  return json({ member: memberFromRow(row, role, certifications) }, 200, publicCorsHeaders(request));
}

function publicMemberOptionFromRow(row) {
  const info = roleDefinition(row.role);
  return {
    id: String(row.id),
    uid: row.uid == null ? null : String(row.uid),
    username: String(row.username),
    displayName: displayNameFromRow(row),
    avatarUrl: avatarUrlFromRow(row),
    role: info.label,
    roleLevel: info.level,
    roleKey: info.key,
  };
}

async function searchMembers(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }
  const query = String(new URL(request.url).searchParams.get("q") || "").trim();
  if (!query) {
    throw new ApiError(400, "请输入 UID、昵称或用户名。", "VALIDATION");
  }
  if ([...query].length > 64) {
    throw new ApiError(400, "搜索内容不能超过 64 个字符。", "VALIDATION");
  }
  const result = await rpc("search_members", { p_query: query });
  const rows = result.ok && Array.isArray(result.data) ? result.data.slice() : [];

  // 始终补充按用户名匹配的账号，兼容旧 search_members RPC 未匹配 username 的情况。
  const filters = [`username=ilike.${encodeLikeValue(query)}`];
  if (!result.ok) {
    filters.push(`display_name=ilike.${encodeLikeValue(query)}`);
    if (/^[1-9][0-9]{0,18}$/.test(query)) {
      filters.push(`uid=eq.${encodeFilterValue(query)}`);
    }
    if (UUID_RE.test(query)) {
      filters.push(`id=eq.${encodeFilterValue(query)}`);
    }
  }
  const accountResults = await Promise.all(
    filters.map((filter) =>
      rest(`accounts?${filter}&select=${ACCOUNT_SELECT}&order=uid.asc&limit=20`)
    )
  );
  if (!result.ok && !accountResults.some((item) => item.ok)) {
    must(result, "search members");
  }
  const accountById = new Map();
  accountResults.forEach((accountResult) => {
    if (accountResult.ok && Array.isArray(accountResult.data)) {
      accountResult.data.forEach((account) => {
        if (account && account.id) accountById.set(String(account.id), account);
      });
    }
  });
  const knownIds = new Set(rows.map((row) => String(row.id)));
  const extraAccounts = Array.from(accountById.values()).filter(
    (account) => !knownIds.has(String(account.id))
  );
  if (extraAccounts.length) {
    const ids = extraAccounts
      .map((account) => requireUuid(account.id, "search member"))
      .filter(Boolean);
    const roleMap = new Map();
    if (ids.length) {
      const roleResult = await rest(
        `user_roles?user_id=in.(${ids.join(",")})&select=user_id,role`
      );
      if (roleResult.ok && Array.isArray(roleResult.data)) {
        roleResult.data.forEach((role) => {
          roleMap.set(String(role.user_id), role.role);
        });
      }
    }
    extraAccounts.forEach((account) => {
      rows.push({
        ...account,
        role: roleMap.get(String(account.id)) || "游客",
      });
    });
  }
  return json({ members: rows.map(publicMemberOptionFromRow) }, 200);
}

function generateCdkCode() {
  const bytes = randomBytes(12);
  let raw = "";
  for (let i = 0; i < 12; i++) {
    raw += CDK_ALPHABET[bytes[i] % CDK_ALPHABET.length];
  }
  return `MS-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

async function redeemCdk(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }
  const input = await readJson(request);
  const code = typeof input.code === "string" ? input.code.trim() : "";
  if (!code) {
    throw new ApiError(400, "请输入 CDK。", "VALIDATION");
  }
  if ([...code].length > 64) {
    throw new ApiError(400, "CDK 格式不正确。", "VALIDATION");
  }
  if (user.roleLevel !== 0) {
    throw new ApiError(400, "当前账号不是游客，无需转正。", "VALIDATION");
  }
  const result = await rpc("redeem_cdk", { p_code: code, p_user_id: user.id });
  if (!result.ok) {
    if (result.data && result.data.code === "P0001") {
      throw new ApiError(400, String(result.data.message || "CDK 无效或已经被使用。"), "VALIDATION");
    }
    must(result, "redeem cdk");
  }
  const account = await loadAccountById(user.id);
  const role = await loadRole(account.id);
  return json({ user: userFromRow(account, role) }, 200);
}

async function createCdk(request) {
  const user = await requireRoleLevel(request, 3, "需要管理员权限。");
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateCdkCode();
    const result = await rpc("create_cdk", { p_created_by: user.id, p_code: code });
    if (result.ok) {
      return json({ code }, 201);
    }
    const dbCode = result.data && result.data.code;
    const dbMessage = result.data && result.data.message;
    if (dbCode === "P0001") {
      const message = String(dbMessage || "CDK 创建失败。");
      if (message.includes("冲突")) continue;
      throw new ApiError(403, message, "FORBIDDEN");
    }
    must(result, "create cdk");
  }
  throw new ApiError(503, "CDK 生成失败，请稍后重试。", "SERVICE_UNAVAILABLE");
}

async function requireRoleLevel(request, minLevel, message) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }
  if (user.roleLevel < minLevel) {
    throw new ApiError(403, message, "FORBIDDEN");
  }
  return user;
}

async function requireAdmin(request) {
  return await requireRoleLevel(request, 3, "需要管理员权限。");
}

function adminAccountFromRow(row) {
  const info = roleDefinition(row.role);
  return {
    id: String(row.id),
    uid: row.uid == null ? null : String(row.uid),
    username: String(row.username),
    displayName: displayNameFromRow(row),
    avatarUrl: avatarUrlFromRow(row),
    role: info.label,
    roleLevel: info.level,
    roleKey: info.key,
    bannedUntil: activeBanUntil(row),
    isBanned: isBannedRow(row),
    createdAt: row.created_at || null,
  };
}

async function adminSearchAccounts(request) {
  await requireAdmin(request);
  const query = String(new URL(request.url).searchParams.get("q") || "").trim();
  if (!query) {
    throw new ApiError(400, "请输入查询内容。", "VALIDATION");
  }
  if ([...query].length > 64) {
    throw new ApiError(400, "查询内容不能超过 64 个字符。", "VALIDATION");
  }
  const result = await rpc("admin_search_accounts", { p_query: query });
  if (!result.ok) must(result, "admin search accounts");
  const rows = Array.isArray(result.data) ? result.data : [];
  return json({ accounts: rows.map(adminAccountFromRow) }, 200);
}

function adminPendingReportFromRow(row, includePreviousHandler) {
  return {
    ...reportFromRow(row),
    reportedUsername: row.reported_username == null ? "" : String(row.reported_username),
    reportedDisplayName: row.reported_display_name == null
      ? ""
      : String(row.reported_display_name),
    reportedUid: row.reported_uid == null ? null : String(row.reported_uid),
    reportedRole: roleFromRow({ role: row.reported_role }),
    reportedRoleLevel: roleLevelFromRow({ role: row.reported_role }),
    acceptedBy:
      reportStatusFromRow(row) === 0 || row.accepted_by == null
        ? null
        : String(row.accepted_by),
    previousHandler:
      includePreviousHandler && reportStatusFromRow(row) === 0 && row.handler
        ? String(row.handler)
        : "",
  };
}

function allReportFromRow(row) {
  return {
    ...reportFromRow(row),
    acceptedBy:
      reportStatusFromRow(row) === 0 || row.accepted_by == null
        ? null
        : String(row.accepted_by),
    rejectedAt: row.rejected_at || null,
    previousHandler:
      reportStatusFromRow(row) === 0 && row.handler ? String(row.handler) : "",
    reporter: {
      id: row.reporter_id == null ? null : String(row.reporter_id),
      uid: row.reporter_uid == null ? null : String(row.reporter_uid),
      username: row.reporter_username == null ? "" : String(row.reporter_username),
      displayName:
        row.reporter_display_name == null ? "" : String(row.reporter_display_name),
    },
    reported: {
      id: row.reported_id == null ? null : String(row.reported_id),
      uid: row.reported_uid == null ? null : String(row.reported_uid),
      username: row.reported_username == null ? "" : String(row.reported_username),
      displayName:
        row.reported_display_name == null ? "" : String(row.reported_display_name),
    },
  };
}

async function adminPendingReportsFallback(admin) {
  // 不依赖 RPC 和 accepted_by 列：先按状态读取，失败时读取全部举报再在内存中筛选。
  let result = await rest(
    "reports?status=in.(0,1)&select=*&order=created_at.desc&limit=500"
  );
  if (!result.ok) {
    result = await rest("reports?select=*&order=created_at.desc&limit=500");
  }
  const rows = must(result, "read pending reports fallback");
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return [];
  const adminId = String(admin.id || "");
  const adminName = adminHandlerName(admin);

  const reportedIds = Array.from(
    new Set(
      list
        .map((row) => String(row.reported_id || ""))
        .filter((id) => UUID_RE.test(id))
    )
  );
  const accountsById = new Map();
  const rolesById = new Map();
  if (reportedIds.length) {
    const accountResult = await rest(
      `accounts?id=in.(${reportedIds.join(",")})&select=*`
    );
    if (accountResult.ok) {
      (Array.isArray(accountResult.data) ? accountResult.data : []).forEach((account) => {
        accountsById.set(String(account.id), account);
      });
    } else {
      console.error(`[MilkSec API] read pending report accounts failed (${accountResult.status})`);
    }

    const roleResult = await rest(
      `user_roles?user_id=in.(${reportedIds.join(",")})&select=*`
    );
    if (roleResult.ok) {
      (Array.isArray(roleResult.data) ? roleResult.data : []).forEach((role) => {
        rolesById.set(String(role.user_id), role.role);
      });
    } else {
      console.error(`[MilkSec API] read pending report roles failed (${roleResult.status})`);
    }
  }

  function isOwnProcessing(row) {
    if (row.accepted_by !== undefined && row.accepted_by !== null) {
      return String(row.accepted_by) === adminId;
    }
    return String(row.handler || "").trim() === adminName;
  }

  return list
    .filter((row) => {
      const status = reportStatusFromRow(row);
      if (status === 1) {
        return isOwnProcessing(row);
      }
      if (status !== 0) return false;
      if (isReopenedReportHiddenFromAdmin(row, admin)) return false;
      const roleLevel = parseRoleLevel(rolesById.get(String(row.reported_id)) || "");
      return roleLevel <= 1;
    })
    .map((row) => {
      const account = accountsById.get(String(row.reported_id)) || {};
      return {
        ...row,
        reported_username: account.username == null ? "" : account.username,
        reported_display_name:
          account.display_name == null ? "" : account.display_name,
        reported_uid: account.uid == null ? null : account.uid,
        reported_role: rolesById.get(String(row.reported_id)) || "游客",
        accepted_by:
          row.accepted_by == null && reportStatusFromRow(row) === 1
            ? admin.id
            : row.accepted_by,
      };
    });
}

async function adminPendingReports(request) {
  const admin = await requireAdmin(request);
  const includePreviousHandler = Number(admin.roleLevel || 0) >= 5;
  if (includePreviousHandler) {
    // 5 级需要看到打回举报的原处理人，直接读取 reports 表以保留 handler 字段。
    const rows = await adminPendingReportsFallback(admin);
    return json(
      {
        reports: rows
          .filter((row) => !isReopenedReportHiddenFromAdmin(row, admin))
          .map((row) =>
            adminPendingReportFromRow(row, includePreviousHandler)
          ),
      },
      200
    );
  }
  const result = await rpc("admin_pending_reports", { p_user_id: admin.id });
  if (result.ok) {
    const rows = Array.isArray(result.data) ? result.data : [];
    return json(
      {
        reports: rows
          .filter((row) => !isReopenedReportHiddenFromAdmin(row, admin))
          .map((row) =>
            adminPendingReportFromRow(row, includePreviousHandler)
          ),
      },
      200
    );
  }
  console.error(
    `[MilkSec API] admin_pending_reports RPC failed (${result.status}); using REST fallback`
  );
  const rows = await adminPendingReportsFallback(admin);
  return json(
    {
      reports: rows
        .filter((row) => !isReopenedReportHiddenFromAdmin(row, admin))
        .map((row) =>
          adminPendingReportFromRow(row, includePreviousHandler)
        ),
    },
    200
  );
}

async function allReportsFallback() {
  const result = await rest("reports?select=*&order=created_at.desc&limit=500");
  const rows = must(result, "read all reports fallback");
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return [];
  const ids = new Set();
  list.forEach((row) => {
    [row.reporter_id, row.reported_id].forEach((value) => {
      const id = String(value || "");
      if (UUID_RE.test(id)) ids.add(id);
    });
  });
  const accountsById = new Map();
  if (ids.size) {
    const accountResult = await rest(
      `accounts?id=in.(${Array.from(ids).join(",")})&select=*`
    );
    if (accountResult.ok) {
      (Array.isArray(accountResult.data) ? accountResult.data : []).forEach((account) => {
        accountsById.set(String(account.id), account);
      });
    } else {
      console.error(`[MilkSec API] read all reports accounts failed (${accountResult.status})`);
    }
  }
  return list.map((row) => {
    const reporter = accountsById.get(String(row.reporter_id || "")) || {};
    const reported = accountsById.get(String(row.reported_id || "")) || {};
    return {
      ...row,
      reporter_uid: reporter.uid,
      reporter_username: reporter.username,
      reporter_display_name: reporter.display_name,
      reported_uid: reported.uid,
      reported_username: reported.username,
      reported_display_name: reported.display_name,
    };
  });
}

async function allReports(request) {
  const user = await requireRoleLevel(request, 5, "需要 5 级权限。");
  // 直接读取 reports 表，避免依赖旧 RPC，并保留打回举报的原处理人字段。
  const rows = await allReportsFallback();
  return json(
    {
      reports: rows
        .filter((row) => !isReopenedReportHiddenFromAdmin(row, user))
        .map(allReportFromRow),
    },
    200
  );
}

function recentRejectionFromRow(row, accountsById) {
  const base = reportFromRow(row);
  const reporter = accountsById.get(String(row.reporter_id || "")) || {};
  const reported = accountsById.get(String(row.reported_id || "")) || {};
  return {
    ...base,
    rejectedAt: row.rejected_at || row.created_at || null,
    reporter: {
      id: row.reporter_id == null ? null : String(row.reporter_id),
      uid: reporter.uid == null ? null : String(reporter.uid),
      username: reporter.username == null ? "" : String(reporter.username),
      displayName: reporter.display_name == null ? "" : String(reporter.display_name),
    },
    reported: {
      id: row.reported_id == null ? null : String(row.reported_id),
      uid: reported.uid == null ? null : String(reported.uid),
      username: reported.username == null ? "" : String(reported.username),
      displayName: reported.display_name == null ? "" : String(reported.display_name),
    },
  };
}

async function recentRejections(request) {
  await requireRoleLevel(request, 4, "需要 4 级权限。");
  let result = await rest(
    "reports?status=eq.3&select=*&order=rejected_at.desc&limit=200"
  );
  let usingRejectedAt = true;
  if (!result.ok) {
    usingRejectedAt = false;
    result = await rest("reports?status=eq.3&select=*&order=created_at.desc&limit=200");
  }
  const rows = must(result, "read recent rejections");
  const cutoff = Date.now() - 3 * 24 * 60 * 60 * 1000;
  const list = (Array.isArray(rows) ? rows : []).filter((row) => {
    const raw = usingRejectedAt && row.rejected_at ? row.rejected_at : row.created_at;
    const timestamp = Date.parse(String(raw || ""));
    return Number.isFinite(timestamp) && timestamp >= cutoff;
  });
  const ids = new Set();
  list.forEach((row) => {
    [row.reporter_id, row.reported_id].forEach((value) => {
      const id = String(value || "");
      if (UUID_RE.test(id)) ids.add(id);
    });
  });
  const accountsById = new Map();
  if (ids.size) {
    const accountResult = await rest(
      `accounts?id=in.(${Array.from(ids).join(",")})&select=*`
    );
    if (accountResult.ok) {
      (Array.isArray(accountResult.data) ? accountResult.data : []).forEach((account) => {
        accountsById.set(String(account.id), account);
      });
    }
  }
  return json(
    { reports: list.map((row) => recentRejectionFromRow(row, accountsById)) },
    200
  );
}

function adminHandlerName(admin) {
  return (admin && (admin.displayName || admin.username)) || DEFAULT_HANDLER;
}

function isReopenedReportHiddenFromAdmin(row, admin) {
  if (!row || reportStatusFromRow(row) !== 0) return false;
  const handlerName = String(adminHandlerName(admin) || "").trim();
  const rowHandler = String(row.handler || "").trim();
  const handlerMatches = Boolean(rowHandler && handlerName && rowHandler === handlerName);
  const blockerMatches =
    row.accepted_by !== undefined &&
    row.accepted_by !== null &&
    String(row.accepted_by) === String(admin.id);
  return handlerMatches || blockerMatches;
}

function isRpcUnavailable(result) {
  const code = result && result.data && result.data.code;
  return Boolean(result && (result.status === 404 || result.status === 400 || code === "PGRST202"));
}

function reportDatabase(result, label) {
  if (result && result.ok) return result.data;
  const data = result && result.data && typeof result.data === "object" ? result.data : {};
  const detail = [data.code, data.message].filter(Boolean).join(": ");
  const status = result ? result.status : "unknown";
  console.error(
    `[MilkSec API] ${label} failed (${status})${detail ? `: ${detail}` : ""}`
  );
  throw new ApiError(
    503,
    `举报数据库操作失败（${detail || "HTTP " + status}）。`,
    "REPORT_DATABASE_ERROR"
  );
}

async function adminAcceptReportFallback(admin, reportId) {
  const read = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&select=*&limit=1`
  );
  const rows = reportDatabase(read, "read report for accept fallback");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有查到这条举报记录。", "REPORT_NOT_FOUND");
  }
  if (reportStatusFromRow(row) !== 0) {
    throw new ApiError(409, "这条举报当前不能受理。", "REPORT_STATE");
  }
  if (isReopenedReportHiddenFromAdmin(row, admin)) {
    throw new ApiError(403, "这条举报已由你驳回并打回，不能再次操作。", "FORBIDDEN");
  }
  const reportedId = String(row.reported_id || "");
  if (!UUID_RE.test(reportedId)) {
    throw new ApiError(409, "这条举报当前不能受理。", "REPORT_STATE");
  }
  const reportedRole = await loadRole(reportedId);
  if (reportedRole > 1) {
    throw new ApiError(409, "这条举报当前不能受理。", "REPORT_STATE");
  }
  const handler = adminHandlerName(admin);
  let updated = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&status=eq.0&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { status: 1, handler, accepted_by: admin.id },
    }
  );
  if (!updated.ok && updated.status === 400) {
    // 兼容没有 accepted_by 列的旧 reports 表。
    updated = await rest(
      `reports?id=eq.${encodeFilterValue(reportId)}&status=eq.0&select=*`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: { status: 1, handler },
      }
    );
  }
  const updatedRows = reportDatabase(updated, "accept report fallback");
  const next = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (!next || !next.id) {
    throw new ApiError(409, "这条举报已被其他管理员受理，或状态已经变化。", "REPORT_STATE");
  }
  return next;
}

async function adminFinalizeReportFallback(admin, reportId, action, resultText) {
  const read = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&select=*&limit=1`
  );
  const rows = reportDatabase(read, "read report for finalize fallback");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有查到这条举报记录。", "REPORT_NOT_FOUND");
  }
  const handler = adminHandlerName(admin);
  const hasAcceptedBy = row.accepted_by !== undefined && row.accepted_by !== null;
  const isOwn = hasAcceptedBy
    ? String(row.accepted_by) === String(admin.id)
    : String(row.handler || "").trim() === handler;
  const canManageAny = Number(admin.roleLevel || 0) >= 5;
  if (reportStatusFromRow(row) !== 1 || (!isOwn && !canManageAny)) {
    throw new ApiError(409, "这条举报当前不能处理，或不是由你受理的。", "REPORT_STATE");
  }
  const ownershipFilter = canManageAny
    ? "status=eq.1"
    : hasAcceptedBy
      ? `status=eq.1&accepted_by=eq.${encodeFilterValue(admin.id)}`
      : `status=eq.1&handler=eq.${encodeFilterValue(handler)}`;
  const updated = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&${ownershipFilter}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: {
        status: action === "complete" ? 2 : 3,
        handler,
        result: resultText,
      },
    }
  );
  const updatedRows = reportDatabase(updated, "finalize report fallback");
  const next = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (!next || !next.id) {
    throw new ApiError(409, "这条举报已经不能处理，或状态已经变化。", "REPORT_STATE");
  }
  return next;
}

async function adminRejectReport(admin, reportId, reason) {
  const read = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&select=*&limit=1`
  );
  const rows = reportDatabase(read, "read report for reject");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有查到这条举报记录。", "REPORT_NOT_FOUND");
  }
  const status = reportStatusFromRow(row);
  if (status !== 0 && status !== 1) {
    throw new ApiError(409, "这条举报当前不能驳回。", "REPORT_STATE");
  }
  if (isReopenedReportHiddenFromAdmin(row, admin)) {
    throw new ApiError(403, "这条举报已由你驳回并打回，不能再次操作。", "FORBIDDEN");
  }
  const handler = adminHandlerName(admin);
  if (status === 1) {
    const hasAcceptedBy = row.accepted_by !== undefined && row.accepted_by !== null;
    const isOwn = hasAcceptedBy
      ? String(row.accepted_by) === String(admin.id)
      : String(row.handler || "").trim() === handler;
    if (!isOwn && Number(admin.roleLevel || 0) < 5) {
      throw new ApiError(409, "这条举报当前不能驳回，或不是由你受理的。", "REPORT_STATE");
    }
  }
  const baseBody = { status: 3, handler, result: reason };
  if ("accepted_by" in row) baseBody.accepted_by = admin.id;
  let updated = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&status=in.(0,1)&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { ...baseBody, rejected_at: new Date().toISOString() },
    }
  );
  if (!updated.ok && updated.status === 400) {
    // 兼容尚未添加 rejected_at 列的旧表。
    updated = await rest(
      `reports?id=eq.${encodeFilterValue(reportId)}&status=in.(0,1)&select=*`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: baseBody,
      }
    );
  }
  const updatedRows = reportDatabase(updated, "reject report");
  const next = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (!next || !next.id) {
    throw new ApiError(409, "这条举报已经不能驳回，或状态已经变化。", "REPORT_STATE");
  }
  return next;
}

async function adminReopenReport(request) {
  await requireRoleLevel(request, 4, "需要 4 级权限。");
  const input = await readJson(request);
  const reportId = String(input.id || "").trim();
  if (!UUID_RE.test(reportId)) {
    throw new ApiError(400, "举报编号格式不正确。", "VALIDATION");
  }
  const read = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&select=*&limit=1`
  );
  const rows = reportDatabase(read, "read report for reopen");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有查到这条举报记录。", "REPORT_NOT_FOUND");
  }
  if (reportStatusFromRow(row) !== 3) {
    throw new ApiError(409, "这条举报当前不在驳回状态。", "REPORT_STATE");
  }
  const patches = [
    { status: 0, result: "" },
    { status: 0, result: null },
  ];
  if ("rejected_at" in row) {
    patches.push({ status: 0, result: "", rejected_at: null });
    patches.push({ status: 0, result: null, rejected_at: null });
  }
  let updated = null;
  for (const body of patches) {
    updated = await rest(
      `reports?id=eq.${encodeFilterValue(reportId)}&status=eq.3&select=*`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body,
      }
    );
    if (updated.ok) break;
  }
  if (!updated || !updated.ok) {
    const rpcResult = await rpc("admin_finalize_report", {
      p_report_id: reportId,
      p_status: 0,
      p_handler: row.handler || adminHandlerName(admin),
      p_result: "",
    });
    if (rpcResult.ok) {
      updated = rpcResult;
    }
  }
  const updatedRows = reportDatabase(updated, "reopen report");
  const next = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (!next || !next.id) {
    throw new ApiError(409, "这条举报已经不在驳回状态。", "REPORT_STATE");
  }
  return json({ report: reportFromRow(next) }, 200);
}

async function adminAcceptReport(request) {
  const admin = await requireAdmin(request);
  const input = await readJson(request);
  const reportId = String(input.id || "").trim();
  if (!UUID_RE.test(reportId)) {
    throw new ApiError(400, "举报编号格式不正确。", "VALIDATION");
  }
  const read = await rest(
    `reports?id=eq.${encodeFilterValue(reportId)}&select=*&limit=1`
  );
  if (
    read.ok &&
    Array.isArray(read.data) &&
    read.data[0] &&
    isReopenedReportHiddenFromAdmin(read.data[0], admin)
  ) {
    throw new ApiError(403, "这条举报已由你驳回并打回，不能再次操作。", "FORBIDDEN");
  }
  const result = await rpc("admin_accept_report", {
    p_report_id: reportId,
    p_user_id: admin.id,
    p_handler: adminHandlerName(admin),
  });
  if (!result.ok) {
    if (isRpcUnavailable(result)) {
      console.error(
        `[MilkSec API] admin_accept_report RPC failed (${result.status}); using REST fallback`
      );
      const row = await adminAcceptReportFallback(admin, reportId);
      return json({ report: { ...reportFromRow(row), acceptedBy: admin.id } }, 200);
    }
    const dbCode = result.data && result.data.code;
    const dbMessage = result.data && result.data.message;
    if (dbCode === "P0001") {
      throw new ApiError(409, String(dbMessage || "这条举报当前不能受理。"), "REPORT_STATE");
    }
    reportDatabase(result, "admin accept report");
  }
  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row || !row.id) {
    console.error(
      "[MilkSec API] admin_accept_report returned an unexpected payload; using REST fallback"
    );
    const fallbackRow = await adminAcceptReportFallback(admin, reportId);
    return json({ report: { ...reportFromRow(fallbackRow), acceptedBy: admin.id } }, 200);
  }
  return json({ report: { ...reportFromRow(row), acceptedBy: admin.id } }, 200);
}

async function adminFinalizeReport(request) {
  const admin = await requireAdmin(request);
  const input = await readJson(request);
  const reportId = String(input.id || "").trim();
  const action = String(input.action || "");
  const result = typeof input.result === "string" ? input.result.trim() : "";
  if (!UUID_RE.test(reportId)) {
    throw new ApiError(400, "举报编号格式不正确。", "VALIDATION");
  }
  if (action !== "complete" && action !== "reject") {
    throw new ApiError(400, "处理结果只能是处理完毕或驳回。", "VALIDATION");
  }
  if (action === "reject" && !result) {
    throw new ApiError(400, "请填写驳回原因。", "VALIDATION");
  }
  if ([...result].length > 300) {
    throw new ApiError(
      400,
      action === "reject" ? "驳回原因不能超过 300 个字。" : "处理反馈不能超过 300 个字。",
      "VALIDATION"
    );
  }
  if (action === "reject") {
    const row = await adminRejectReport(admin, reportId, result);
    return json({ report: reportFromRow(row) }, 200);
  }
  const resultRpc = await rpc("admin_finalize_report", {
    p_report_id: reportId,
    p_status: 2,
    p_handler: adminHandlerName(admin),
    p_result: result,
  });
  if (!resultRpc.ok) {
    if (isRpcUnavailable(resultRpc)) {
      console.error(
        `[MilkSec API] admin_finalize_report RPC failed (${resultRpc.status}); using REST fallback`
      );
      const row = await adminFinalizeReportFallback(admin, reportId, action, result);
      return json({ report: reportFromRow(row) }, 200);
    }
    const dbCode = resultRpc.data && resultRpc.data.code;
    const dbMessage = resultRpc.data && resultRpc.data.message;
    if (dbCode === "P0001") {
      if (Number(admin.roleLevel || 0) >= 5) {
        console.error(
          "[MilkSec API] admin_finalize_report RPC rejected level-5 request; using REST fallback"
        );
        const row = await adminFinalizeReportFallback(admin, reportId, "complete", result);
        return json({ report: reportFromRow(row) }, 200);
      }
      throw new ApiError(409, String(dbMessage || "这条举报当前不能处理。"), "REPORT_STATE");
    }
    reportDatabase(resultRpc, "admin finalize report");
  }
  const row = Array.isArray(resultRpc.data) ? resultRpc.data[0] : null;
  if (!row || !row.id) {
    console.error(
      "[MilkSec API] admin_finalize_report returned an unexpected payload; using REST fallback"
    );
    const fallbackRow = await adminFinalizeReportFallback(admin, reportId, "complete", result);
    return json({ report: reportFromRow(fallbackRow) }, 200);
  }
  return json({ report: reportFromRow(row) }, 200);
}

const ADMIN_CLEARABLE_FIELDS = {
  avatar: "avatar_url",
  displayName: "display_name",
  bio: "bio",
};

async function adminClearProfile(request) {
  const admin = await requireAdmin(request);
  const input = await readJson(request);
  const uid = String(input.uid == null ? "" : input.uid).trim();
  const field = String(input.field || "");
  const column = ADMIN_CLEARABLE_FIELDS[field];
  if (!column) {
    throw new ApiError(400, "不支持删除这个主页字段。", "VALIDATION");
  }
  if (!/^[1-9][0-9]{0,18}$/.test(uid)) {
    throw new ApiError(400, "成员 UID 格式不正确。", "VALIDATION");
  }
  const found = await rest(
    `accounts?uid=eq.${encodeFilterValue(uid)}&select=${ACCOUNT_SELECT}&limit=1`
  );
  const foundRows = must(found, "find profile for admin clear");
  const row = Array.isArray(foundRows) ? foundRows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有找到这个成员主页。", "MEMBER_NOT_FOUND");
  }
  if (String(row.id) === String(admin.id)) {
    throw new ApiError(400, "不能在这里删除自己的资料，请使用编辑主页。", "VALIDATION");
  }
  const updated = await rest(
    `accounts?id=eq.${encodeFilterValue(row.id)}&select=${ACCOUNT_SELECT}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { [column]: null },
    }
  );
  const updatedRows = must(updated, "clear profile field");
  const nextRow = Array.isArray(updatedRows) ? updatedRows[0] : null;
  if (!nextRow || !nextRow.id) {
    console.error("[MilkSec API] clear profile field returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  if (field === "avatar" && row.avatar_url) {
    await deleteAvatarObject(row.avatar_url);
  }
  const role = await loadRole(nextRow.id);
  const certifications = await loadCertifications(nextRow.id);
  return json({ member: memberFromRow(nextRow, role, certifications) }, 200);
}

function cleanCertificationLabel(value) {
  if (typeof value !== "string") {
    throw new ApiError(400, "认证标签格式不正确。", "VALIDATION");
  }
  const cleaned = Array.from(
    value
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
  if (!cleaned.length) {
    throw new ApiError(400, "认证标签不能为空。", "VALIDATION");
  }
  if (cleaned.length > 24) {
    throw new ApiError(400, "认证标签不能超过 24 个字符。", "VALIDATION");
  }
  return cleaned.join("");
}

function assertCertificationStorage(result) {
  const code = result && result.data && result.data.code;
  if (code === "42P01" || code === "PGRST205") {
    throw new ApiError(
      503,
      "认证数据表尚未初始化，请先在 Supabase SQL Editor 执行 supabase-certifications.sql。",
      "CERTIFICATION_TABLE_MISSING"
    );
  }
}

function certificationDatabase(result, label) {
  if (result && result.ok) return result.data;
  const data = result && result.data && typeof result.data === "object" ? result.data : {};
  const detail = [data.code, data.message].filter(Boolean).join(": ");
  const status = result ? result.status : "unknown";
  console.error(
    `[MilkSec API] ${label} failed (${status})${detail ? `: ${detail}` : ""}`
  );
  if (data.code === "42P01" || data.code === "PGRST205") {
    throw new ApiError(
      503,
      "认证数据表尚未初始化，请先在 Supabase SQL Editor 执行 supabase-certifications.sql。",
      "CERTIFICATION_TABLE_MISSING"
    );
  }
  if (data.code === "42501") {
    throw new ApiError(
      503,
      "认证表写入权限不足，请执行 supabase-grants.sql，或重新执行 supabase-certifications.sql 为 service_role 授权。",
      "CERTIFICATION_PERMISSION"
    );
  }
  throw new ApiError(
    503,
    `认证数据库操作失败（${detail || "HTTP " + status}）。`,
    "CERTIFICATION_DATABASE_ERROR"
  );
}

async function adminCertification(request) {
  const admin = await requireRoleLevel(request, 4, "需要 4 级权限。");
  const input = await readJson(request);
  const action = String(input.action || "");
  const uid = String(input.uid == null ? "" : input.uid).trim();
  if (!/^[1-9][0-9]{0,18}$/.test(uid)) {
    throw new ApiError(400, "成员 UID 格式不正确。", "VALIDATION");
  }
  const found = await rest(
    `accounts?uid=eq.${encodeFilterValue(uid)}&select=${ACCOUNT_SELECT}&limit=1`
  );
  const foundRows = must(found, "find member for certification");
  const row = Array.isArray(foundRows) ? foundRows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有找到这个成员主页。", "MEMBER_NOT_FOUND");
  }
  const userId = requireUuid(row.id, "certification user");
  const certId =
    action === "update" || action === "delete"
      ? requireUuid(String(input.id || "").trim(), "certification id")
      : null;

  if (action === "add") {
    const label = cleanCertificationLabel(input.label);
    const existing = await loadCertifications(userId);
    if (existing.length >= 3) {
      throw new ApiError(409, "每位成员最多只能有 3 个认证。", "CERTIFICATION_LIMIT");
    }
    const result = await rest("certifications", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: [{ user_id: userId, label, created_by: admin.id }],
    });
    if (!result.ok) {
      if (result.data && result.data.code === "P0001") {
        throw new ApiError(
          409,
          String(result.data.message || "每位成员最多只能有 3 个认证。"),
          "CERTIFICATION_LIMIT"
        );
      }
      certificationDatabase(result, "add certification");
    }
  } else if (action === "update" || action === "delete") {
    const owned = await rest(
      `certifications?id=eq.${encodeFilterValue(certId)}&user_id=eq.${encodeFilterValue(userId)}&select=id&limit=1`
    );
    const ownedRows = certificationDatabase(owned, "find certification");
    if (!Array.isArray(ownedRows) || !ownedRows[0]) {
      throw new ApiError(404, "没有找到这个认证。", "CERTIFICATION_NOT_FOUND");
    }
    if (action === "update") {
      const label = cleanCertificationLabel(input.label);
      const updated = await rest(
        `certifications?id=eq.${encodeFilterValue(certId)}&select=id,label`,
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: { label, updated_at: new Date().toISOString() },
        }
      );
      certificationDatabase(updated, "update certification");
    } else {
      const deleted = await rest(
        `certifications?id=eq.${encodeFilterValue(certId)}`,
        { method: "DELETE", headers: { Prefer: "return=minimal" } }
      );
      certificationDatabase(deleted, "delete certification");
    }
  } else {
    throw new ApiError(400, "不支持的认证操作。", "VALIDATION");
  }

  const role = await loadRole(row.id);
  const certifications = await loadCertifications(row.id);
  return json({ member: memberFromRow(row, role, certifications) }, 200);
}

function cleanNickname(value) {
  return Array.from(
    String(value || "")
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
  )
    .slice(0, 25)
    .join("");
}

async function adminRegisterAccount(request) {
  await requireAdmin(request);
  const input = await readJson(request);
  const username = typeof input.username === "string" ? input.username.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const displayName = cleanNickname(input.displayName);

  if ([...username].length < 3 || [...username].length > 24) {
    throw new ApiError(400, "账号长度需要在 3–24 位之间。", "VALIDATION");
  }
  if (/\s/u.test(username)) {
    throw new ApiError(400, "账号里不能有空格。", "VALIDATION");
  }
  if ([...password].length < 6 || [...password].length > 64) {
    throw new ApiError(400, "密码长度需要在 6–64 位之间。", "VALIDATION");
  }
  if (Array.from(displayName).length < 1 || Array.from(displayName).length > 24) {
    throw new ApiError(400, "昵称长度需要在 1–24 个字符之间。", "VALIDATION");
  }

  const result = await rpc("admin_create_member", {
    p_username: username,
    p_password: password,
    p_display_name: displayName,
  });
  if (!result.ok) {
    const dbCode = result.data && result.data.code;
    const dbMessage = result.data && result.data.message;
    if (dbCode === "P0001") {
      const message = String(dbMessage || "提交的内容不符合要求，请检查后再试。");
      const duplicate = message.includes("已经被注册");
      throw new ApiError(duplicate ? 409 : 400, message, duplicate ? "CONFLICT" : "VALIDATION");
    }
    must(result, "admin create member");
  }
  const row = Array.isArray(result.data) ? result.data[0] : null;
  if (!row || !row.id) {
    console.error("[MilkSec API] admin_create_member returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  const account = await loadAccountById(row.id);
  const role = await loadRole(account.id);
  return json({ user: userFromRow(account, role) }, 201);
}

async function findAccountForBan(identifier) {
  const raw = String(identifier || "").trim();
  if (!raw) {
    throw new ApiError(400, "请填写用户名、UID 或 UUID。", "VALIDATION");
  }
  if ([...raw].length > 64) {
    throw new ApiError(400, "账号标识不能超过 64 个字符。", "VALIDATION");
  }
  let page;
  if (UUID_RE.test(raw)) {
    page = `accounts?id=eq.${encodeFilterValue(raw)}&select=${ACCOUNT_SELECT}&limit=1`;
  } else if (/^[1-9][0-9]{0,18}$/.test(raw)) {
    page = `accounts?uid=eq.${encodeFilterValue(raw)}&select=${ACCOUNT_SELECT}&limit=1`;
  } else {
    page = `accounts?username=ilike.${encodeFilterValue(raw)}&select=${ACCOUNT_SELECT}&limit=1`;
  }
  const result = await rest(page);
  const rows = must(result, "find account for ban");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) {
    throw new ApiError(404, "没有找到这个账号。", "ACCOUNT_NOT_FOUND");
  }
  return row;
}

async function adminSetBan(request) {
  const admin = await requireAdmin(request);
  const input = await readJson(request);
  const target = await findAccountForBan(input.identifier);
  const targetId = requireUuid(target.id, "ban target");
  if (targetId === admin.id) {
    throw new ApiError(400, "不能封禁或解封当前登录的管理员账号。", "VALIDATION");
  }
  const targetRoleLevel = await loadRole(targetId);
  if (targetRoleLevel >= admin.roleLevel) {
    throw new ApiError(403, "只能封禁或解封权限低于自己的账号。", "FORBIDDEN");
  }

  let bannedUntil = null;
  const hasDuration =
    input.duration !== null &&
    input.duration !== undefined &&
    String(input.duration).trim() !== "";
  if (hasDuration) {
    if (typeof input.duration === "boolean") {
      throw new ApiError(400, "封禁时长格式不正确。", "VALIDATION");
    }
    const duration = Number(input.duration);
    const unit = String(input.unit || "hours").trim().toLowerCase();
    const unitHours = unit === "days" ? 24 : unit === "hours" ? 1 : 0;
    if (!unitHours) {
      throw new ApiError(400, "封禁时长单位只能是小时或天。", "VALIDATION");
    }
    if (!Number.isFinite(duration) || !Number.isInteger(duration) || duration < 1) {
      throw new ApiError(400, "封禁时长必须是大于 0 的整数。", "VALIDATION");
    }
    const totalHours = duration * unitHours;
    if (totalHours > 365 * 24) {
      throw new ApiError(400, "封禁时长不能超过 365 天。", "VALIDATION");
    }
    bannedUntil = new Date(Date.now() + totalHours * 60 * 60 * 1000).toISOString();
  } else if (input.bannedUntil !== null && input.bannedUntil !== undefined && String(input.bannedUntil).trim() !== "") {
    // 兼容旧版前端（缓存中的旧 JS 仍可能提交解封时间）。
    const rawUntil = input.bannedUntil;
    const timestamp = Date.parse(String(rawUntil));
    if (!Number.isFinite(timestamp)) {
      throw new ApiError(400, "封禁到期时间格式不正确。", "VALIDATION");
    }
    if (timestamp <= Date.now()) {
      throw new ApiError(400, "封禁到期时间必须晚于当前时间。", "VALIDATION");
    }
    bannedUntil = new Date(timestamp).toISOString();
  }
  const result = await rest(
    `accounts?id=eq.${encodeFilterValue(targetId)}&select=${ACCOUNT_SELECT}`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: { banned_until: bannedUntil },
    }
  );
  const rows = must(result, "update account ban");
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || !row.id) {
    console.error("[MilkSec API] update account ban returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }
  if (bannedUntil) {
    const deleteResult = await rest(
      `sessions?user_id=eq.${encodeFilterValue(row.id)}`,
      { method: "DELETE", headers: { Prefer: "return=minimal" } }
    );
    if (!deleteResult.ok) must(deleteResult, "clear banned sessions");
  }
  const role = await loadRole(row.id);
  return json({ account: adminAccountFromRow({ ...row, role }) }, 200);
}

function avatarPublicUrl(baseUrl, objectPath) {
  return `${baseUrl}/storage/v1/object/public/${AVATAR_BUCKET}/${objectPath}`;
}

async function uploadAvatarObject(objectPath, bytes, contentType) {
  const { url, key } = supabaseConfig();
  let response;
  try {
    response = await fetch(`${url}/storage/v1/object/${AVATAR_BUCKET}/${objectPath}`, {
      method: "POST",
      headers: serviceHeaders(key, {
        "Content-Type": contentType,
        "Cache-Control": "max-age=31536000",
        "x-upsert": "false",
      }),
      body: bytes,
    });
  } catch (cause) {
    console.error("[MilkSec API] Avatar storage request failed:", cause && cause.message ? cause.message : cause);
    throw new ApiError(503, "头像上传失败，请稍后重试。", "UPLOAD_FAILED");
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    console.error(`[MilkSec API] Avatar storage upload failed (${response.status}): ${text.slice(0, 300)}`);
    throw new ApiError(502, "头像上传失败，请稍后重试。", "UPLOAD_FAILED");
  }
}

async function deleteAvatarObject(publicUrl) {
  if (!publicUrl) return;
  const { url, key } = supabaseConfig();
  const prefix = avatarPublicUrl(url, "");
  if (!publicUrl.startsWith(prefix)) return;
  const objectPath = publicUrl.slice(prefix.length).split("?")[0];
  if (!objectPath) return;
  try {
    const response = await fetch(`${url}/storage/v1/object/${AVATAR_BUCKET}/${objectPath}`, {
      method: "DELETE",
      headers: serviceHeaders(key),
    });
    if (!response.ok) {
      console.error(`[MilkSec API] Old avatar cleanup failed (${response.status})`);
    }
  } catch (cause) {
    console.error("[MilkSec API] Old avatar cleanup failed:", cause && cause.message ? cause.message : cause);
  }
}

async function updateAvatar(request) {
  const { user } = await getSessionUser(request);
  if (!user) {
    throw new ApiError(401, MESSAGES.unauthenticated, "UNAUTHENTICATED");
  }

  const contentType = String(request.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!AVATAR_TYPES[contentType]) {
    throw new ApiError(415, "只支持 JPG、PNG、WebP、GIF 或 AVIF 图片。", "UNSUPPORTED_MEDIA_TYPE");
  }

  const bytes = await readBinary(request, MAX_AVATAR_BYTES, "头像不能超过 4MB。");
  if (!imageSignatureMatches(bytes, contentType)) {
    throw new ApiError(415, "图片内容与格式不匹配，请换一张图片。", "UNSUPPORTED_MEDIA_TYPE");
  }

  let compressed;
  try {
    compressed = await compressAvatarImage(bytes, contentType);
  } catch (error) {
    console.error(
      "[MilkSec API] Avatar compression failed:",
      error && error.message ? error.message : error
    );
    throw new ApiError(400, "图片无法处理，请换一张图片后重试。", "IMAGE_PROCESSING_FAILED");
  }

  const { url: baseUrl } = supabaseConfig();
  const userId = requireUuid(user.id, "avatar update");
  const objectPath = `${userId}/${Date.now().toString(36)}-${randomBytes(8).toString("hex")}.${compressed.extension}`;
  await uploadAvatarObject(objectPath, compressed.bytes, compressed.contentType);
  const publicUrl = avatarPublicUrl(baseUrl, objectPath);

  let result;
  try {
    result = await rest(
      `accounts?id=eq.${encodeFilterValue(userId)}&select=${ACCOUNT_SELECT}`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: { avatar_url: publicUrl },
      }
    );
  } catch (error) {
    await deleteAvatarObject(publicUrl);
    throw error;
  }
  if (!result.ok) {
    await deleteAvatarObject(publicUrl);
    must(result, "update avatar");
  }
  const rows = result.data;
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || !row.id) {
    console.error("[MilkSec API] update avatar returned an unexpected payload");
    throw new ApiError(503, MESSAGES.service, "SERVICE_UNAVAILABLE");
  }

  await deleteAvatarObject(user.avatarUrl);
  return json({ user: userFromRow(row, user.roleLevel) }, 200);
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

async function handleRequest(request) {
  let corsHeaders = {};
  try {
    const url = new URL(request.url);
    const routeMatch = url.pathname.match(/\/api\/([^/]+)\/?$/);
    const route = routeMatch ? routeMatch[1] : "";
    const method = request.method.toUpperCase();

    if (route === "member" && (method === "GET" || method === "HEAD" || method === "OPTIONS")) {
      corsHeaders = publicCorsHeaders(request);
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
    }

    // /api/me 与 /api/logout 对白名单 FinOS 源站开放带凭据 CORS，实现子站登录态同步。
    if (FINOS_SESSION_CORS_ROUTES[route] && finosRequestOrigin(request)) {
      corsHeaders = sessionCorsHeaders(request, FINOS_SESSION_CORS_ROUTES[route]);
      if (method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders });
      }
    }

    if (method !== "GET" && method !== "HEAD") {
      // 仅退出接口允许白名单 FinOS 源站跨源调用，其余写接口仍要求同源。
      assertSameOrigin(request, route === "logout" ? FINOS_PUBLIC_ORIGINS : null);
    }

    if (route === "register") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await register(request);
    }
    if (route === "login") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await login(request);
    }
    if (route === "logout") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return mergeResponseHeaders(await logout(request), corsHeaders);
    }
    if (route === "me") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return mergeResponseHeaders(await me(request), corsHeaders);
    }
    if (route === "report") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await report(request);
    }
    if (route === "report-status") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await reportStatus(request);
    }
    if (route === "my-reports") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await myReports(request);
    }
    if (route === "profile") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await updateProfile(request);
    }
    if (route === "member") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await memberProfile(request);
    }
    if (route === "member-search") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await searchMembers(request);
    }
    if (route === "admin-search") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await adminSearchAccounts(request);
    }
    if (route === "admin-register") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminRegisterAccount(request);
    }
    if (route === "admin-ban") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminSetBan(request);
    }
    if (route === "admin-reports") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await adminPendingReports(request);
    }
    if (route === "all-reports") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await allReports(request);
    }
    if (route === "recent-rejections") {
      if (method !== "GET" && method !== "HEAD") {
        throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      }
      return await recentRejections(request);
    }
    if (route === "admin-clear-profile") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminClearProfile(request);
    }
    if (route === "admin-certification") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminCertification(request);
    }
    if (route === "admin-accept-report") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminAcceptReport(request);
    }
    if (route === "admin-finalize-report") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminFinalizeReport(request);
    }
    if (route === "admin-reopen-report") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await adminReopenReport(request);
    }
    if (route === "redeem-cdk") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await redeemCdk(request);
    }
    if (route === "create-cdk") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await createCdk(request);
    }
    if (route === "avatar") {
      if (method !== "POST") throw new ApiError(405, "请求方式不支持。", "METHOD_NOT_ALLOWED");
      return await updateAvatar(request);
    }

    throw new ApiError(404, "接口不存在。", "NOT_FOUND");
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status >= 500) {
        console.error(`[MilkSec API] ${error.code}: ${error.message}`);
      }
      return json({ error: error.message, code: error.code }, error.status, corsHeaders);
    }
    console.error("[MilkSec API] Unhandled error:", error && error.stack ? error.stack : error);
    return json({ error: MESSAGES.internal, code: "INTERNAL" }, 500, corsHeaders);
  }
}

export function createApiHandler(env) {
  if (env) runtimeEnv = env;
  return handleRequest;
}

export default async function handler(request) {
  return handleRequest(request);
}
