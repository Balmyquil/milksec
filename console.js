(function () {
  "use strict";

  const el = {
    topbar: document.getElementById("topbar"),
    navUser: document.getElementById("navUser"),
    navAvatar: document.getElementById("navAvatar"),
    navUserChip: document.getElementById("navUserChip"),
    navUsername: document.getElementById("navUsername"),
    navLogout: document.getElementById("navLogout"),
    serviceBanner: document.getElementById("serviceBanner"),
    serviceBannerText: document.getElementById("serviceBannerText"),
    consoleLoading: document.getElementById("consoleLoading"),
    consoleError: document.getElementById("consoleError"),
    consoleErrorText: document.getElementById("consoleErrorText"),
    consoleRetry: document.getElementById("consoleRetry"),
    consoleContent: document.getElementById("consoleContent"),
    consoleName: document.getElementById("consoleName"),
    avatarEditButton: document.getElementById("avatarEditButton"),
    consoleAvatar: document.getElementById("consoleAvatar"),
    consoleIdentityName: document.getElementById("consoleIdentityName"),
    factRole: document.getElementById("factRole"),
    factUsername: document.getElementById("factUsername"),
    factId: document.getElementById("factId"),
    factCreated: document.getElementById("factCreated"),
    factLogin: document.getElementById("factLogin"),
    copyIdButton: document.getElementById("copyIdButton"),
    logoutButton: document.getElementById("logoutButton"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    checking: false,
    loggingOut: false,
  };

  let toastTimer = null;
  const dateTimeFormatter = new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  function formatDateTime(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";
    return dateTimeFormatter.format(date).replace(/\//g, ".");
  }

  function displayLabel(account) {
    return (account.displayName || "").trim() || account.username;
  }

  function showToast(message, tone) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.classList.toggle("is-error", tone === "error");
    el.toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      el.toast.classList.remove("show");
    }, 3200);
  }

  function markServiceOnline() {
    el.serviceBanner.hidden = true;
    el.serviceBannerText.textContent = "";
    el.serviceBanner.classList.remove("is-error");
  }

  function markServiceIssue(message) {
    el.serviceBannerText.textContent = message || "服务暂时不可用，请稍后重试。";
    el.serviceBanner.hidden = false;
    el.serviceBanner.classList.add("is-error");
  }

  function avatarCssUrl(url) {
    return 'url("' + String(url).replace(/["\\\n\r]/g, encodeURIComponent) + '")';
  }

  function applyAvatarVisual(host, label, avatarUrl) {
    if (!host) return;
    const letterNode = host.querySelector(".avatar-letter");
    const initial = Array.from(label || "M")[0].toUpperCase();
    if (avatarUrl) {
      host.classList.add("has-image");
      host.style.backgroundImage = avatarCssUrl(avatarUrl);
      if (letterNode) letterNode.textContent = "";
      else host.textContent = "";
    } else {
      host.classList.remove("has-image");
      host.style.backgroundImage = "";
      if (letterNode) letterNode.textContent = initial;
      else host.textContent = initial;
    }
  }

  function setHeader(account) {
    el.navUser.hidden = !account;
    el.navLogout.disabled = false;
    if (account) {
      const label = displayLabel(account);
      el.navUsername.textContent = label;
      applyAvatarVisual(el.navAvatar, label, account.avatarUrl);
      const chip = el.navUsername.closest(".nav-user-chip");
      if (chip) chip.title = "修改昵称和头像：" + label;
    } else {
      el.navUsername.textContent = "";
      applyAvatarVisual(el.navAvatar, "M", null);
    }
  }

  function applyAccount(account) {
    state.account = account;
    const label = displayLabel(account);
    el.consoleName.textContent = label;
    if (el.consoleIdentityName) el.consoleIdentityName.textContent = label;
    applyAvatarVisual(el.avatarEditButton, label, account.avatarUrl);
    el.factRole.textContent = account.role || "游客";
    el.factUsername.textContent = account.username;
    el.factId.textContent = account.id ? "#" + account.id.slice(0, 8) + "…" : "—";
    el.factId.title = account.id || "";
    el.factCreated.textContent = formatDateTime(account.createdAt);
    el.factLogin.textContent = formatDateTime(account.lastLoginAt || new Date().toISOString());
    document.title = "主界面 // " + label + " · MilkSec";
    setHeader(account);
  }

  function renderAccount(account) {
    applyAccount(account);
    el.consoleLoading.hidden = true;
    el.consoleError.hidden = true;
    el.consoleContent.hidden = false;
  }

  function showError(message) {
    el.consoleLoading.hidden = true;
    el.consoleContent.hidden = true;
    el.consoleError.hidden = false;
    el.consoleErrorText.textContent = message || "服务暂时不可用，请稍后重试。";
    setHeader(null);
  }

  function checkSession() {
    if (state.checking) return;
    const initial = window.__MILKSEC_ACCOUNT__;
    if (initial && typeof initial === "object" && initial.id && initial.username) {
      try {
        delete window.__MILKSEC_ACCOUNT__;
      } catch (_) {
        window.__MILKSEC_ACCOUNT__ = null;
      }
      markServiceOnline();
      renderAccount(initial);
      el.consoleRetry.disabled = false;
      return;
    }
    state.checking = true;
    el.consoleRetry.disabled = true;
    el.consoleLoading.hidden = false;
    el.consoleError.hidden = true;
    el.consoleContent.hidden = true;

    Promise.resolve(AuthAPI.me())
      .then(function (account) {
        if (!account) {
          window.location.replace("login.html?next=app.html");
          return;
        }
        markServiceOnline();
        renderAccount(account);
      })
      .catch(function (error) {
        const message = error && error.message ? error.message : "服务暂时不可用，请稍后重试。";
        showError(message);
      })
      .then(function () {
        state.checking = false;
        el.consoleRetry.disabled = false;
      });
  }

  function handleLogout() {
    if (state.loggingOut || state.checking) return;
    state.loggingOut = true;
    el.navLogout.disabled = true;
    el.logoutButton.disabled = true;
    Promise.resolve(AuthAPI.logout())
      .then(function () {
        window.location.replace("login.html");
      })
      .catch(function (error) {
        state.loggingOut = false;
        setHeader(state.account);
        el.logoutButton.disabled = false;
        const message = error && error.message ? error.message : "退出失败，请稍后重试。";
        markServiceIssue(message);
        showToast(message, "error");
      });
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } finally {
      area.remove();
    }
    if (!ok) throw new Error("copy failed");
  }

  function handleCopyId() {
    if (!state.account || !state.account.id) return;
    copyText(state.account.id)
      .then(function () {
        showToast("成员编号已复制。", "success");
      })
      .catch(function () {
        showToast("复制失败，请手动选择成员编号。", "error");
      });
  }

  function bindEvents() {
    el.consoleRetry.addEventListener("click", checkSession);
    el.navLogout.addEventListener("click", handleLogout);
    el.logoutButton.addEventListener("click", handleLogout);
    el.copyIdButton.addEventListener("click", handleCopyId);
    el.avatarEditButton.addEventListener("click", function () {
      if (window.ProfileUI) window.ProfileUI.open();
    });
    if (el.navUserChip) {
      el.navUserChip.addEventListener("click", function () {
        if (window.ProfileUI) window.ProfileUI.open();
      });
    }
    window.addEventListener(
      "scroll",
      function () {
        el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
      },
      { passive: true }
    );
  }

  function init() {
    if (window.ProfileUI) {
      window.ProfileUI.init({
        getAccount: function () {
          return state.account;
        },
        onUpdated: function (account) {
          applyAccount(account);
        },
      });
    }
    bindEvents();
    el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    checkSession();
  }

  init();
})();
