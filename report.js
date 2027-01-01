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
    reportTabs: document.getElementById("reportTabs"),
    reportTabSubmit: document.getElementById("reportTabSubmit"),
    reportTabQuery: document.getElementById("reportTabQuery"),
    reportSubmitView: document.getElementById("reportSubmitView"),
    reportQueryView: document.getElementById("reportQueryView"),
    reportQueryForm: document.getElementById("reportQueryForm"),
    reportQueryField: document.getElementById("reportQueryField"),
    reportQueryId: document.getElementById("reportQueryId"),
    reportQueryIdError: document.getElementById("reportQueryIdError"),
    reportQueryButton: document.getElementById("reportQueryButton"),
    reportQueryLabel: document.getElementById("reportQueryLabel"),
    reportQueryAlert: document.getElementById("reportQueryAlert"),
    reportQueryAlertText: document.getElementById("reportQueryAlertText"),
    reportQueryResult: document.getElementById("reportQueryResult"),
    queryStatusBadge: document.getElementById("queryStatusBadge"),
    queryResultId: document.getElementById("queryResultId"),
    queryResultReportedId: document.getElementById("queryResultReportedId"),
    queryResultStatus: document.getElementById("queryResultStatus"),
    queryHandlerRow: document.getElementById("queryHandlerRow"),
    queryResultHandler: document.getElementById("queryResultHandler"),
    queryResultRow: document.getElementById("queryResultRow"),
    queryResultResult: document.getElementById("queryResultResult"),
    queryResultCreated: document.getElementById("queryResultCreated"),
    queryResultDetails: document.getElementById("queryResultDetails"),
    reportTabMine: document.getElementById("reportTabMine"),
    reportMineView: document.getElementById("reportMineView"),
    reportMineLogin: document.getElementById("reportMineLogin"),
    reportMineLoading: document.getElementById("reportMineLoading"),
    reportMineAlert: document.getElementById("reportMineAlert"),
    reportMineAlertText: document.getElementById("reportMineAlertText"),
    reportMineList: document.getElementById("reportMineList"),
    reportMineEmpty: document.getElementById("reportMineEmpty"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    loading: false,
    checking: false,
    querying: false,
    mineLoading: false,
    tab: "submit",
  };

  let toastTimer = null;
  const reportIdPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const reportStatusLabels = {
    0: "未处理",
    1: "处理中",
    2: "处理完毕",
    3: "驳回",
  };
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
    if (state.tab === "mine") refreshMineView();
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
    if (state.tab === "mine") refreshMineView();
  }

  /* ---------- 举报 / 查询切换 ---------- */
  function setReportTab(tab) {
    state.tab = tab === "query" ? "query" : tab === "mine" ? "mine" : "submit";
    el.reportTabs.dataset.mode = state.tab;
    el.reportTabSubmit.setAttribute("aria-selected", String(state.tab === "submit"));
    el.reportTabQuery.setAttribute("aria-selected", String(state.tab === "query"));
    el.reportTabMine.setAttribute("aria-selected", String(state.tab === "mine"));
    el.reportSubmitView.hidden = state.tab !== "submit";
    el.reportQueryView.hidden = state.tab !== "query";
    el.reportMineView.hidden = state.tab !== "mine";
    if (state.tab === "mine") refreshMineView();
  }

  function clearQueryInputError() {
    el.reportQueryField.classList.remove("has-error");
    el.reportQueryIdError.textContent = "";
    el.reportQueryId.removeAttribute("aria-invalid");
  }

  function setQueryInputError(message) {
    el.reportQueryField.classList.add("has-error");
    el.reportQueryIdError.textContent = message;
    el.reportQueryId.setAttribute("aria-invalid", "true");
  }

  function clearQueryAlert() {
    el.reportQueryAlert.hidden = true;
    el.reportQueryAlertText.textContent = "";
  }

  function showQueryAlert(message) {
    el.reportQueryResult.hidden = true;
    el.reportQueryAlertText.textContent = message;
    el.reportQueryAlert.hidden = false;
  }

  function setQueryLoading(isLoading) {
    state.querying = Boolean(isLoading);
    el.reportQueryButton.disabled = state.querying;
    el.reportQueryButton.classList.toggle("is-loading", state.querying);
    el.reportQueryId.disabled = state.querying;
    el.reportQueryLabel.textContent = state.querying ? "查询中…" : "查询";
  }

  function renderQueryResult(report) {
    const statusValue = Number(report.status);
    const status =
      Number.isInteger(statusValue) && statusValue >= 0 && statusValue <= 3
        ? statusValue
        : 0;
    const label = reportStatusLabels[status];
    el.queryResultId.textContent = report.id || "—";
    el.queryResultReportedId.textContent = report.reportedId || "—";
    el.queryResultStatus.textContent = label;
    el.queryStatusBadge.textContent = label;
    el.queryStatusBadge.className = "query-status status-" + status;
    const hasHandler = status === 1 || status === 2 || status === 3;
    const finalized = status === 2 || status === 3;
    el.queryHandlerRow.hidden = !hasHandler;
    el.queryResultRow.hidden = !finalized;
    el.queryResultHandler.textContent = hasHandler
      ? report.handler || "Server Console Forcely"
      : "—";
    el.queryResultResult.textContent = finalized
      ? report.result || "处理人未设置反馈"
      : "—";
    el.queryResultCreated.textContent = formatDateTime(report.createdAt);
    el.queryResultDetails.textContent = report.details || "（无补充详情）";
    el.reportQueryResult.hidden = false;
  }

  function handleQuerySubmit(event) {
    event.preventDefault();
    if (state.querying) return;
    clearQueryInputError();
    clearQueryAlert();
    el.reportQueryResult.hidden = true;

    const reportId = el.reportQueryId.value.trim().replace(/^#/, "");
    if (!reportId) {
      setQueryInputError("请输入举报编号。");
      el.reportQueryId.focus();
      return;
    }
    if (!reportIdPattern.test(reportId)) {
      setQueryInputError("举报编号格式不正确，请粘贴完整的 UUID 编号。");
      el.reportQueryId.focus();
      return;
    }
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getReportStatus !== "function") {
      showQueryAlert("查询功能还没有加载好，请刷新页面后再试。");
      return;
    }

    setQueryLoading(true);
    Promise.resolve(AuthAPI.getReportStatus(reportId))
      .then(function (report) {
        setQueryLoading(false);
        markServiceOnline();
        if (!report || !report.id) {
          showQueryAlert("没有查到这条举报记录。");
          return;
        }
        renderQueryResult(report);
      })
      .catch(function (error) {
        setQueryLoading(false);
        const message = error && error.message ? error.message : "查询失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showQueryAlert(message);
      });
  }

  function reportStatusValue(report) {
    const value = Number(report && report.status);
    return Number.isInteger(value) && value >= 0 && value <= 3 ? value : 0;
  }

  function clearMineAlert() {
    el.reportMineAlert.hidden = true;
    el.reportMineAlertText.textContent = "";
  }

  function showMineAlert(message) {
    el.reportMineAlertText.textContent = message;
    el.reportMineAlert.hidden = false;
  }

  function makeNode(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderMineList(reports) {
    el.reportMineList.replaceChildren();
    reports.forEach(function (report) {
      const statusValue = reportStatusValue(report);
      const statusLabel = reportStatusLabels[statusValue];
      const card = makeNode("article", "report-mine-card");
      const head = makeNode("div", "report-mine-head");
      head.append(
        makeNode("span", "report-mine-id", "#" + (report.id || "—")),
        makeNode("span", "query-status status-" + statusValue, statusLabel)
      );

      const facts = makeNode("dl", "report-mine-facts");
      const factItems = [
        ["被举报人", report.reportedId || "—"],
        ["提交时间", formatDateTime(report.createdAt)],
        ["处理情况", statusLabel],
      ];
      if (statusValue === 1 || statusValue === 2 || statusValue === 3) {
        factItems.push(["处理人", report.handler || "Server Console Forcely"]);
      }
      if (statusValue === 2 || statusValue === 3) {
        factItems.push(["处理详情", report.result || "处理人未设置反馈"]);
      }
      factItems.forEach(function (item) {
        const row = makeNode("div");
        row.append(makeNode("dt", "", item[0]), makeNode("dd", "", item[1]));
        facts.appendChild(row);
      });

      const details = makeNode(
        "p",
        "report-mine-details",
        report.details || "（无补充详情）"
      );
      const actions = makeNode("div", "report-mine-actions");
      const button = makeNode("button", "btn btn-outline report-mine-query", "查看这条进度");
      button.type = "button";
      button.setAttribute("data-report-id", report.id || "");
      actions.appendChild(button);
      card.append(head, facts, details, actions);
      el.reportMineList.appendChild(card);
    });
  }

  function refreshMineView() {
    if (!state.account) {
      el.reportMineLogin.hidden = false;
      el.reportMineLoading.hidden = true;
      el.reportMineList.hidden = true;
      el.reportMineEmpty.hidden = true;
      clearMineAlert();
      return;
    }
    el.reportMineLogin.hidden = true;
    loadMyReports();
  }

  function loadMyReports() {
    if (state.mineLoading) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getMyReports !== "function") {
      showMineAlert("我的举报功能还没有加载好，请刷新页面后再试。");
      return;
    }
    state.mineLoading = true;
    el.reportMineLogin.hidden = true;
    el.reportMineLoading.hidden = false;
    el.reportMineList.hidden = true;
    el.reportMineEmpty.hidden = true;
    clearMineAlert();
    Promise.resolve(AuthAPI.getMyReports())
      .then(function (reports) {
        state.mineLoading = false;
        el.reportMineLoading.hidden = true;
        if (!state.account) return;
        if (!Array.isArray(reports) || reports.length === 0) {
          el.reportMineEmpty.hidden = false;
          return;
        }
        renderMineList(reports);
        el.reportMineList.hidden = false;
      })
      .catch(function (error) {
        state.mineLoading = false;
        el.reportMineLoading.hidden = true;
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        const message = error && error.message ? error.message : "读取举报记录失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showMineAlert(message);
      });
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
          ? "举报已提交 · 记录编号：" + report.id + "。请保存完整编号，可在“查询进度”中查看处理情况。"
          : "举报已提交。";
        el.reportResult.hidden = false;
        if (report && report.id) el.reportResult.title = "记录编号：" + report.id;
        if (report && report.id) {
          el.reportQueryId.value = report.id;
          clearQueryInputError();
        }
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
    el.reportQueryForm.addEventListener("submit", handleQuerySubmit);
    el.reportTabs.addEventListener("click", function (event) {
      const button = event.target.closest("[data-report-tab]");
      if (!button) return;
      setReportTab(button.getAttribute("data-report-tab"));
    });
    el.reportQueryId.addEventListener("input", function () {
      clearQueryInputError();
      clearQueryAlert();
      el.reportQueryResult.hidden = true;
    });
    el.reportMineList.addEventListener("click", function (event) {
      const button = event.target.closest("[data-report-id]");
      if (!button) return;
      const reportId = button.getAttribute("data-report-id");
      if (!reportId) return;
      el.reportQueryId.value = reportId;
      clearQueryInputError();
      clearQueryAlert();
      setReportTab("query");
      el.reportQueryButton.click();
    });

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
    setReportTab("submit");
    el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    checkSession();
  }

  init();
})();
