(function (root) {
  "use strict";

  const API_BASE = "";
  const DEFAULT_ERROR = "请求没有成功，请稍后重试。";
  const SERVICE_ERROR = "服务暂时不可用，请稍后重试。";
  const NETWORK_ERROR = "无法连接到服务，请检查网络后重试。";
  const ACCOUNT_CACHE_KEY = "milksec_account_cache_v1";
  const ACCOUNT_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

  class ApiError extends Error {
    constructor(message, code, status) {
      super(message);
      this.name = "ApiError";
      this.code = code || "REQUEST_FAILED";
      this.status = Number(status) || 0;
    }
  }

  function accountStorage() {
    try {
      return root && root.localStorage ? root.localStorage : null;
    } catch (_) {
      return null;
    }
  }

  function getCachedAccount() {
    const storage = accountStorage();
    if (!storage) return null;
    try {
      const raw = storage.getItem(ACCOUNT_CACHE_KEY);
      if (!raw) return null;
      const cached = JSON.parse(raw);
      if (
        !cached ||
        !cached.account ||
        !cached.account.id ||
        !cached.account.username ||
        !Number.isFinite(Number(cached.savedAt))
      ) {
        storage.removeItem(ACCOUNT_CACHE_KEY);
        return null;
      }
      if (Date.now() - Number(cached.savedAt) > ACCOUNT_CACHE_TTL_MS) {
        storage.removeItem(ACCOUNT_CACHE_KEY);
        return null;
      }
      return cached.account;
    } catch (_) {
      return null;
    }
  }

  function cacheAccount(account) {
    const storage = accountStorage();
    if (!storage) return;
    try {
      if (!account || !account.id || !account.username) {
        storage.removeItem(ACCOUNT_CACHE_KEY);
        return;
      }
      storage.setItem(
        ACCOUNT_CACHE_KEY,
        JSON.stringify({ account: account, savedAt: Date.now() })
      );
    } catch (_) {}
  }

  function clearCachedAccount() {
    const storage = accountStorage();
    if (!storage) return;
    try {
      storage.removeItem(ACCOUNT_CACHE_KEY);
    } catch (_) {}
  }

  async function request(path, options) {
    const settings = options || {};
    const init = {
      method: settings.method || "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
    };
    if (settings.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(settings.body);
    } else if (settings.rawBody !== undefined) {
      init.headers["Content-Type"] = settings.contentType || "application/octet-stream";
      init.body = settings.rawBody;
    }

    let response;
    try {
      response = await fetch(`${API_BASE}/api${path}`, init);
    } catch (cause) {
      throw new ApiError(NETWORK_ERROR, "NETWORK", 0);
    }

    let data = null;
    const text = await response.text().catch(() => "");
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = null;
      }
    }

    if (!response.ok) {
      let message = data && typeof data.error === "string" && data.error ? data.error : "";
      if (!message) {
        message = response.status >= 500 ? SERVICE_ERROR : DEFAULT_ERROR;
      }
      throw new ApiError(
        message,
        data && data.code ? String(data.code) : "REQUEST_FAILED",
        response.status
      );
    }

    return data || {};
  }

  async function me() {
    try {
      const data = await request("/me");
      const user = data.user || null;
      if (user) cacheAccount(user);
      else clearCachedAccount();
      return user;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearCachedAccount();
        return null;
      }
      throw error;
    }
  }

  async function register(username, password, displayName) {
    const body = { username, password };
    if (typeof displayName === "string" && displayName.trim()) {
      body.displayName = displayName.trim();
    }
    const data = await request("/register", {
      method: "POST",
      body,
    });
    if (data.user) cacheAccount(data.user);
    return data.user;
  }

  async function login(username, password) {
    const data = await request("/login", {
      method: "POST",
      body: { username, password },
    });
    if (data.user) cacheAccount(data.user);
    return data.user;
  }

  async function logout() {
    await request("/logout", { method: "POST" });
    clearCachedAccount();
  }

  async function submitReport(reportedId, details) {
    const data = await request("/report", {
      method: "POST",
      body: { reportedId, details: details || "" },
    });
    return data.report;
  }

  async function getReportStatus(reportId) {
    const data = await request("/report-status?id=" + encodeURIComponent(reportId));
    return data.report;
  }

  async function getMyReports() {
    const data = await request("/my-reports");
    return Array.isArray(data.reports) ? data.reports : [];
  }

  async function getMember(uid) {
    const data = await request("/member?uid=" + encodeURIComponent(uid));
    return data.member || null;
  }

  async function searchMembers(query) {
    const data = await request("/member-search?q=" + encodeURIComponent(query));
    return Array.isArray(data.members) ? data.members : [];
  }

  async function updateProfile(displayName, bio) {
    const body = { displayName };
    if (typeof bio === "string") body.bio = bio;
    const data = await request("/profile", {
      method: "POST",
      body,
    });
    if (data.user) cacheAccount(data.user);
    return data.user;
  }

  async function uploadAvatar(file) {
    const data = await request("/avatar", {
      method: "POST",
      rawBody: file,
      contentType: file.type,
    });
    if (data.user) cacheAccount(data.user);
    return data.user;
  }

  async function adminSearch(query) {
    const data = await request("/admin-search?q=" + encodeURIComponent(query));
    return Array.isArray(data.accounts) ? data.accounts : [];
  }

  async function adminRegister(username, displayName, password) {
    const data = await request("/admin-register", {
      method: "POST",
      body: { username, displayName, password },
    });
    return data.user;
  }

  async function adminBan(identifier, duration, unit) {
    const data = await request("/admin-ban", {
      method: "POST",
      body: {
        identifier,
        duration: duration == null || duration === "" ? null : duration,
        unit: unit || "hours",
      },
    });
    return data.account;
  }

  async function adminPendingReports() {
    const data = await request("/admin-reports");
    return Array.isArray(data.reports) ? data.reports : [];
  }

  async function getAllReports() {
    const data = await request("/all-reports");
    return Array.isArray(data.reports) ? data.reports : [];
  }

  async function getRecentRejections() {
    const data = await request("/recent-rejections");
    return Array.isArray(data.reports) ? data.reports : [];
  }

  async function adminClearProfile(uid, field) {
    const data = await request("/admin-clear-profile", {
      method: "POST",
      body: { uid, field },
    });
    return data.member;
  }

  async function adminAddCertification(uid, label) {
    const data = await request("/admin-certification", {
      method: "POST",
      body: { action: "add", uid, label },
    });
    return data.member;
  }

  async function adminUpdateCertification(uid, id, label) {
    const data = await request("/admin-certification", {
      method: "POST",
      body: { action: "update", uid, id, label },
    });
    return data.member;
  }

  async function adminDeleteCertification(uid, id) {
    const data = await request("/admin-certification", {
      method: "POST",
      body: { action: "delete", uid, id },
    });
    return data.member;
  }

  async function adminAcceptReport(reportId) {
    const data = await request("/admin-accept-report", {
      method: "POST",
      body: { id: reportId },
    });
    return data.report;
  }

  async function adminFinalizeReport(reportId, action, result) {
    const data = await request("/admin-finalize-report", {
      method: "POST",
      body: { id: reportId, action, result: result || "" },
    });
    return data.report;
  }

  async function adminReopenReport(reportId) {
    const data = await request("/admin-reopen-report", {
      method: "POST",
      body: { id: reportId },
    });
    return data.report;
  }

  async function redeemCdk(code) {
    const data = await request("/redeem-cdk", {
      method: "POST",
      body: { code },
    });
    if (data.user) cacheAccount(data.user);
    return data.user;
  }

  async function createCdk() {
    const data = await request("/create-cdk", { method: "POST" });
    return data.code;
  }

  root.AuthAPI = Object.freeze({
    me,
    register,
    login,
    logout,
    submitReport,
    getReportStatus,
    getMyReports,
    getMember,
    searchMembers,
    updateProfile,
    uploadAvatar,
    adminSearch,
    adminRegister,
    adminBan,
    adminPendingReports,
    getAllReports,
    getRecentRejections,
    adminClearProfile,
    adminAddCertification,
    adminUpdateCertification,
    adminDeleteCertification,
    adminAcceptReport,
    adminFinalizeReport,
    adminReopenReport,
    redeemCdk,
    createCdk,
    getCachedAccount,
    cacheAccount,
    clearCachedAccount,
    ApiError,
  });
})(typeof window !== "undefined" ? window : globalThis);
