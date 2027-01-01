(function () {
  "use strict";

  const REPORTED_ID_MAX = 64;
  const REPORT_DETAILS_MAX = 300;

  const el = {
    topbar: document.getElementById("topbar"),
    navGuest: document.getElementById("navGuest"),
    navUser: document.getElementById("navUser"),
    navAvatar: document.getElementById("navAvatar"),
    navUsername: document.getElementById("navUsername"),
    navLogout: document.getElementById("navLogout"),
    serviceBanner: document.getElementById("serviceBanner"),
    serviceBannerText: document.getElementById("serviceBannerText"),
    reportLoading: document.getElementById("reportLoading"),
    reportLoginPrompt: document.getElementById("reportLoginPrompt"),
    reportPromptTitle: document.getElementById("reportPromptTitle"),
    reportPromptText: document.getElementById("reportPromptText"),
    reportLoginLink: document.getElementById("reportLoginLink"),
    reportRetry: document.getElementById("reportRetry"),
    reportFormWrap: document.getElementById("reportFormWrap"),
    reportIdentity: document.getElementById("reportIdentity"),
    reportForm: document.getElementById("reportForm"),
    reportField: document.getElementById("reportField"),
    reportedId: document.getElementById("reportedId"),
    reportedIdError: document.getElementById("reportedIdError"),
    reportDetailsField: document.getElementById("reportDetailsField"),
    reportDetails: document.getElementById("reportDetails"),
    reportDetailsError: document.getElementById("reportDetailsError"),
    reportButton: document.getElementById("reportButton"),
    reportLabel: document.getElementById("reportLabel"),
    reportAlert: document.getElementById("reportAlert"),
    reportAlertText: document.getElementById("reportAlertText"),
    reportResult: document.getElementById("reportResult"),
    reportResultText: document.getElementById("reportResultText"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    loading: false,
    checking: false,
  };

  let toastTimer = null;

  function charLength(value) {
    return Array.from(value).length;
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

  function isConnectionError(error) {
    if (!error) return false;
    if (error.status >= 500) return true;
    return error.code === "NETWORK" || error.code === "SERVICE_UNAVAILABLE" || error.code === "INTERNAL";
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

  function updateHeader(account) {
    el.navGuest.hidden = Boolean(account);
    el.navUser.hidden = !account;
    el.navLogout.disabled = false;
    if (account) {
      const label = (account.displayName || "").trim() || account.username;
      el.navUsername.textContent = label;
      applyNavAvatar(label, account.avatarUrl);
      const chip = el.navUsername.closest(".nav-user-chip");
      if (chip) chip.title = "进入成员主界面：" + label;
    } else {
      el.navUsername.textContent = "";
      applyNavAvatar("M", null);
    }
  }

  function applyNavAvatar(label, avatarUrl) {
    if (avatarUrl) {
      el.navAvatar.classList.add("has-image");
      el.navAvatar.style.backgroundImage = 'url("' + String(avatarUrl).replace(/["\\\n\r]/g, encodeURIComponent) + '")';
      el.navAvatar.textContent = "";
    } else {
      el.navAvatar.classList.remove("has-image");
      el.navAvatar.style.backgroundImage = "";
      el.navAvatar.textContent = Array.from(label || "M")[0].toUpperCase();
    }
  }

  /* ---------- 表单错误 ---------- */
  function clearInputError(name) {
    if (name === "reportedId") {
      el.reportField.classList.remove("has-error");
      el.reportedIdError.textContent = "";
      el.reportedId.removeAttribute("aria-invalid");
    } else {
      el.reportDetailsField.classList.remove("has-error");
      el.reportDetailsError.textContent = "";
      el.reportDetails.removeAttribute("aria-invalid");
    }
  }

  function setInputError(name, message) {
    if (name === "reportedId") {
      el.reportField.classList.add("has-error");
      el.reportedIdError.textContent = message;
      el.reportedId.setAttribute("aria-invalid", "true");
    } else {
      el.reportDetailsField.classList.add("has-error");
      el.reportDetailsError.textContent = message;
      el.reportDetails.setAttribute("aria-invalid", "true");
    }
  }

  function clearFeedback() {
    el.reportAlert.hidden = true;
    el.reportAlertText.textContent = "";
    el.reportResult.hidden = true;
    el.reportResultText.textContent = "";
    el.reportResult.removeAttribute("title");
  }

  function showAlert(message) {
    el.reportResult.hidden = true;
    el.reportResultText.textContent = "";
    el.reportAlertText.textContent = message;
    el.reportAlert.hidden = false;
  }

  function clearForm() {
    el.reportedId.value = "";
    el.reportDetails.value = "";
    clearInputError("reportedId");
    clearInputError("reportDetails");
    clearFeedback();
  }

  function setLoading(isLoading) {
    state.loading = Boolean(isLoading);
    el.reportButton.disabled = state.loading;
    el.reportButton.classList.toggle("is-loading", state.loading);
    el.reportedId.disabled = state.loading;
    el.reportDetails.disabled = state.loading;
    el.reportLabel.textContent = state.loading ? "提交中…" : "举报";
    el.navLogout.disabled = state.loading;
  }

  /* ---------- 视图切换 ---------- */
  function showLoginPrompt(title, text, showLogin, showRetry) {
    el.reportLoading.hidden = true;
    el.reportFormWrap.hidden = true;
    el.reportLoginPrompt.hidden = false;
    el.reportPromptTitle.textContent = title;
    el.reportPromptText.textContent = text;
    el.reportLoginLink.hidden = !showLogin;
    el.reportRetry.hidden = !showRetry;
  }

  function showReportForm(account) {
    state.account = account;
    updateHeader(account);
    const label = (account.displayName || "").trim() || account.username;
    el.reportIdentity.textContent = label + " · " + (account.role || "游客");
    el.reportLoading.hidden = true;
    el.reportLoginPrompt.hidden = true;
    el.reportFormWrap.hidden = false;
  }

  function showLoggedOut() {
    state.account = null;
    updateHeader(null);
    clearForm();
    setLoading(false);
    showLoginPrompt(
      "提交举报前请先登录",
      "举报会以你的成员身份提交，方便后续核实与反馈。",
      true,
      false
    );
  }

  async function checkSession() {
    if (state.checking) return;
    state.checking = true;
    el.reportLoading.hidden = false;
    el.reportLoginPrompt.hidden = true;
    el.reportFormWrap.hidden = true;
    el.reportRetry.disabled = true;

    try {
      const account = await AuthAPI.me();
      markServiceOnline();
      if (account) {
        showReportForm(account);
      } else {
        showLoggedOut();
      }
    } catch (error) {
      state.account = null;
      updateHeader(null);
      clearForm();
      markServiceIssue("服务暂时不可用，请稍后重试。");
      showLoginPrompt(
        "暂时无法确认登录状态",
        "服务暂时不可用，请稍后重试。",
        true,
        true
      );
    } finally {
      state.checking = false;
      el.reportRetry.disabled = false;
    }
  }

  /* ---------- 表单校验与提交 ---------- */
  function validateReport() {
    clearInputError("reportedId");
    clearInputError("reportDetails");
    clearFeedback();

    const reportedId = el.reportedId.value.trim();
    const reportDetails = el.reportDetails.value.trim();
    let firstInvalid = null;

    if (!reportedId) {
      setInputError("reportedId", "请填写被举报id。");
      firstInvalid = el.reportedId;
    } else if (charLength(reportedId) > REPORTED_ID_MAX) {
      setInputError("reportedId", "被举报id不能超过 64 个字符。");
      firstInvalid = el.reportedId;
    } else if (/\s/u.test(reportedId)) {
      setInputError("reportedId", "被举报id里不能有空格。");
      firstInvalid = el.reportedId;
    }

    if (charLength(reportDetails) > REPORT_DETAILS_MAX) {
      setInputError("reportDetails", "举报详情不能超过 300 个字。");
      if (!firstInvalid) firstInvalid = el.reportDetails;
    }

    return {
      valid: !firstInvalid,
      reportedId: reportedId,
      reportDetails: reportDetails,
      firstInvalid: firstInvalid,
    };
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (state.loading || !state.account) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.submitReport !== "function") {
      showAlert("举报功能还没有加载好，请刷新页面后再试。");
      return;
    }

    const result = validateReport();
    if (!result.valid) {
      if (result.firstInvalid) result.firstInvalid.focus();
      return;
    }

    setLoading(true);
    Promise.resolve(AuthAPI.submitReport(result.reportedId, result.reportDetails))
      .then(function (report) {
        setLoading(false);
        markServiceOnline();
        el.reportedId.value = "";
        el.reportDetails.value = "";
        clearInputError("reportedId");
        clearInputError("reportDetails");
        el.reportResultText.textContent = report && report.id
          ? "举报已提交 · 记录编号 #" + report.id.slice(0, 8) + "…。"
          : "举报已提交。";
        el.reportResult.hidden = false;
        if (report && report.id) el.reportResult.title = "记录编号：" + report.id;
        showToast("举报已提交。", "success");
        el.reportedId.focus();
      })
      .catch(function (error) {
        setLoading(false);
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          showToast("登录已过期，请重新登录。", "error");
          return;
        }
        const message = error && error.message ? error.message : "举报提交失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showAlert(message);
      });
  }

  function handleLogout() {
    if (state.loading || state.checking) return;
    el.navLogout.disabled = true;
    Promise.resolve(AuthAPI.logout())
      .then(function () {
        markServiceOnline();
        showLoggedOut();
        showToast("会话已结束。", "success");
      })
      .catch(function (error) {
        el.navLogout.disabled = false;
        const message = error && error.message ? error.message : "退出失败，请稍后重试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showToast(message, "error");
      });
  }

  function bindEvents() {
    el.reportForm.addEventListener("submit", handleSubmit);
    el.reportRetry.addEventListener("click", checkSession);
    el.navLogout.addEventListener("click", handleLogout);

    ["reportedId", "reportDetails"].forEach(function (name) {
      el[name].addEventListener("input", function () {
        clearInputError(name);
        clearFeedback();
      });
    });

    window.addEventListener(
      "scroll",
      function () {
        el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
      },
      { passive: true }
    );
  }

  function init() {
    bindEvents();
    el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    checkSession();
  }

  init();
})();
