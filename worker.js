import { createApiHandler } from "./netlify/functions/api.mjs";

function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

async function loadSpaTemplate(request, env) {
  const response = await env.ASSETS.fetch(
    new Request(new URL("/index.html", request.url).toString(), {
      method: "GET",
      headers: { Accept: "text/html" },
    })
  );
  if (response.ok) return await response.text();
  return null;
}

async function renderSpaPage(request, env, requireAuth) {
  const api = createApiHandler(env);
  const meRequest = new Request(new URL("/api/me", request.url).toString(), {
    method: "GET",
    headers: request.headers,
  });
  const meResponse = await api(meRequest);

  if (requireAuth && meResponse.status === 401) {
    return Response.redirect(
      new URL("/login?next=index.html", request.url).toString(),
      302
    );
  }

  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const template = await loadSpaTemplate(request, env);
  if (!template) {
    return new Response("MilkSec 暂时不可用，请稍后重试。", { status: 503, headers });
  }

  if (!meResponse.ok) {
    return new Response(template, { status: 200, headers });
  }

  let payload = null;
  try {
    payload = await meResponse.json();
  } catch (_) {
    payload = null;
  }
  const user = payload && payload.user;
  if (!user) {
    return new Response(template, { status: 200, headers });
  }

  const initialScript = `<script>window.__MILKSEC_ACCOUNT__=${scriptJson(user)};</script>`;
  const html = template.includes("</head>")
    ? template.replace("</head>", `${initialScript}\n</head>`)
    : `${initialScript}\n${template}`;
  return new Response(html, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path.startsWith("/api/")) {
      return createApiHandler(env)(request);
    }

    const isApp =
      path === "/" ||
      path === "/index.html" ||
      path === "/app" ||
      path === "/app.html";
    const isLogin = path === "/login" || path === "/login.html";
    const isReport = path === "/report" || path === "/report.html";
    const isProfile = /^\/[1-9][0-9]{0,18}\/?$/.test(path);

    if (isApp) return renderSpaPage(request, env, true);
    if (isLogin || isReport || isProfile) return renderSpaPage(request, env, false);

    return env.ASSETS.fetch(request);
  },
};
