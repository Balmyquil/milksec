(function () {
  "use strict";

  const REPORTED_ID_MAX = 64;
  const REPORT_DETAILS_MAX = 300;

  const el = {
    topbar: document.getElementById("topbar"),
    navGuest: document.getElementById("navGuest"),
    navUser: document.getElementById("navUser"),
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
    reportedSearch: document.getElementById("reportedSearch"),
    reportedSelectedRow: document.getElementById("reportedSelectedRow"),
    reportedSelected: document.getElementById("reportedSelected"),
    reportedSearchClear: document.getElementById("reportedSearchClear"),
    reportedSearchResults: document.getElementById("reportedSearchResults"),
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
    reportTabAdmin: document.getElementById("reportTabAdmin"),
    reportAdminView: document.getElementById("reportAdminView"),
    reportTabAll: document.getElementById("reportTabAll"),
    reportAllView: document.getElementById("reportAllView"),
    reportTabRecent: document.getElementById("reportTabRecent"),
    reportRecentView: document.getElementById("reportRecentView"),
    recentRejectionsCount: document.getElementById("recentRejectionsCount"),
    recentRejectionsRefresh: document.getElementById("recentRejectionsRefresh"),
    recentRejectionsAlert: document.getElementById("recentRejectionsAlert"),
    recentRejectionsAlertText: document.getElementById("recentRejectionsAlertText"),
    recentRejectionsEmpty: document.getElementById("recentRejectionsEmpty"),
    recentRejectionsList: document.getElementById("recentRejectionsList"),
    allReportTabs: document.getElementById("allReportTabs"),
    allReportPendingCount: document.getElementById("allReportPendingCount"),
    allReportProcessingCount: document.getElementById("allReportProcessingCount"),
    allReportFinalizedCount: document.getElementById("allReportFinalizedCount"),
    allReportCount: document.getElementById("allReportCount"),
    allReportRefresh: document.getElementById("allReportRefresh"),
    allReportAlert: document.getElementById("allReportAlert"),
    allReportAlertText: document.getElementById("allReportAlertText"),
    allReportEmpty: document.getElementById("allReportEmpty"),
    allReportList: document.getElementById("allReportList"),
    adminReportTabs: document.getElementById("adminReportTabs"),
    adminReportNewCount: document.getElementById("adminReportNewCount"),
    adminReportProcessingCount: document.getElementById("adminReportProcessingCount"),
    adminReportCount: document.getElementById("adminReportCount"),
    adminReportRefresh: document.getElementById("adminReportRefresh"),
    adminReportAlert: document.getElementById("adminReportAlert"),
    adminReportAlertText: document.getElementById("adminReportAlertText"),
    adminReportEmpty: document.getElementById("adminReportEmpty"),
    adminReportList: document.getElementById("adminReportList"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    loading: false,
    checking: false,
    querying: false,
    mineLoading: false,
    adminLoading: false,
    adminActionBusy: false,
    adminReports: [],
    adminReportTab: "new",
    allReports: [],
    allReportsLoading: false,
    allReportTab: "pending",
    allReportActionBusy: false,
    recentRejections: [],
    recentRejectionsLoading: false,
    recentActionBusy: false,
    searchSeq: 0,
    searchTimer: null,
    selectedMember: null,
    searchResults: [],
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
    if (window.MilkSecUserChip) window.MilkSecUserChip.render(account || null);
  }

  /* ---------- 表单错误 ---------- */
  function clearInputError(name) {
    if (name === "reportedId") {
      el.reportField.classList.remove("has-error");
      el.reportedIdError.textContent = "";
      el.reportedSearch.removeAttribute("aria-invalid");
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
      el.reportedSearch.setAttribute("aria-invalid", "true");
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

  /* ---------- 被举报成员搜索 ---------- */
  function memberOptionLabel(member) {
    const name = member.displayName || member.username || "成员";
    return name + "（@" + member.username + " · UID " + (member.uid || "—") + "）";
  }

  function hideReportedResults() {
    el.reportedSearchResults.hidden = true;
    el.reportedSearchResults.replaceChildren();
    el.reportedSearch.setAttribute("aria-expanded", "false");
  }

  function showReportedSearchMessage(message) {
    const item = document.createElement("li");
    item.className = "report-user-empty";
    item.textContent = message;
    el.reportedSearchResults.replaceChildren(item);
    el.reportedSearchResults.hidden = false;
    el.reportedSearch.setAttribute("aria-expanded", "true");
  }

  function resetReportedSearch() {
    state.searchSeq += 1;
    window.clearTimeout(state.searchTimer);
    state.searchTimer = null;
    state.selectedMember = null;
    state.searchResults = [];
    el.reportedId.value = "";
    el.reportedSearch.value = "";
    el.reportedSelectedRow.hidden = true;
    el.reportedSelected.textContent = "";
    hideReportedResults();
  }

  function applyResultAvatar(node, member) {
    const label = member.displayName || member.username || "M";
    if (member.avatarUrl) {
      node.style.backgroundImage =
        'url("' + String(member.avatarUrl).replace(/["\\\n\r]/g, encodeURIComponent) + '")';
      node.textContent = "";
    } else {
      node.style.backgroundImage = "";
      node.textContent = Array.from(label)[0].toUpperCase();
    }
  }

  function renderReportedResults(members) {
    if (!members.length) {
      showReportedSearchMessage("没有找到匹配的成员。");
      return;
    }
    const fragment = document.createDocumentFragment();
    members.forEach(function (member) {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "report-user-option";
      button.setAttribute("data-member-id", member.id);

      const avatar = document.createElement("span");
      avatar.className = "report-user-avatar";
      avatar.setAttribute("aria-hidden", "true");
      applyResultAvatar(avatar, member);

      const main = document.createElement("span");
      main.className = "report-user-main";
      const name = document.createElement("span");
      name.className = "report-user-name";
      name.textContent = member.displayName || member.username || "成员";
      const meta = document.createElement("span");
      meta.className = "report-user-meta";
      meta.textContent = "@" + member.username + " · UID " + (member.uid || "—");
      main.append(name, meta);

      const role = document.createElement("span");
      role.className = "report-user-role";
      role.textContent = member.role || "游客";

      button.append(avatar, main, role);
      item.appendChild(button);
      fragment.appendChild(item);
    });
    el.reportedSearchResults.replaceChildren(fragment);
    el.reportedSearchResults.hidden = false;
    el.reportedSearch.setAttribute("aria-expanded", "true");
  }

  function selectReportedMember(member) {
    state.selectedMember = member;
    el.reportedId.value = member.id;
    el.reportedSearch.value = memberOptionLabel(member);
    el.reportedSelected.textContent =
      "已选择：" + memberOptionLabel(member) + " · " + (member.role || "游客");
    el.reportedSelectedRow.hidden = false;
    hideReportedResults();
    clearInputError("reportedId");
    clearFeedback();
  }

  function searchReportedMembers(query) {
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.searchMembers !== "function") {
      setInputError("reportedId", "成员搜索功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const seq = ++state.searchSeq;
    showReportedSearchMessage("正在搜索…");
    Promise.resolve(AuthAPI.searchMembers(query))
      .then(function (members) {
        if (seq !== state.searchSeq) return;
        state.searchResults = Array.isArray(members) ? members : [];
        renderReportedResults(state.searchResults);
      })
      .catch(function (error) {
        if (seq !== state.searchSeq) return;
        state.searchResults = [];
        hideReportedResults();
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        const message = error && error.message ? error.message : "搜索成员失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        setInputError("reportedId", message);
      });
  }

  function handleReportedSearchInput() {
    clearInputError("reportedId");
    clearFeedback();
    window.clearTimeout(state.searchTimer);
    state.searchSeq += 1;

    if (state.selectedMember) {
      state.selectedMember = null;
      el.reportedId.value = "";
      el.reportedSelectedRow.hidden = true;
    }
    const query = el.reportedSearch.value.trim();
    if (!query) {
      state.searchResults = [];
      hideReportedResults();
      return;
    }
    state.searchTimer = window.setTimeout(function () {
      searchReportedMembers(query);
    }, 220);
  }

  function handleReportedResultClick(event) {
    const button = event.target.closest("[data-member-id]");
    if (!button) return;
    const member = state.searchResults.find(function (item) {
      return item.id === button.getAttribute("data-member-id");
    });
    if (member) selectReportedMember(member);
  }

  function handleReportedSearchKeydown(event) {
    const first = el.reportedSearchResults.querySelector("[data-member-id]");
    if (event.key === "Escape") {
      hideReportedResults();
      return;
    }
    if (event.key === "ArrowDown" && first) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.key === "Enter" && first && !el.reportedSearchResults.hidden) {
      event.preventDefault();
      first.click();
    }
  }

  function handleReportedSearchClear() {
    resetReportedSearch();
    clearInputError("reportedId");
    clearFeedback();
    el.reportedSearch.focus();
  }

  function clearForm() {
    resetReportedSearch();
    el.reportDetails.value = "";
    clearInputError("reportedId");
    clearInputError("reportDetails");
    clearFeedback();
  }

  function setLoading(isLoading) {
    state.loading = Boolean(isLoading);
    el.reportButton.disabled = state.loading;
    el.reportButton.classList.toggle("is-loading", state.loading);
    el.reportedSearch.disabled = state.loading;
    el.reportedSearchClear.disabled = state.loading;
    el.reportDetails.disabled = state.loading;
    if (state.loading) hideReportedResults();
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
    const admin = Boolean(account.isAdmin);
    const level5 = Number(account.roleLevel || 0) >= 5;
    const recent = Number(account.roleLevel || 0) >= 4;
    el.reportTabAdmin.hidden = !admin;
    el.reportTabAll.hidden = !level5;
    if (el.reportTabRecent) el.reportTabRecent.hidden = !recent;
    el.reportTabs.classList.toggle("is-admin", admin);
    el.reportTabs.classList.toggle("is-level5", level5);
    updateReportTabLayout();
    const label = (account.displayName || "").trim() || account.username;
    el.reportIdentity.textContent = label + " · " + (account.role || "游客");
    el.reportLoading.hidden = true;
    el.reportLoginPrompt.hidden = true;
    el.reportFormWrap.hidden = false;
    if (state.tab === "mine") refreshMineView();
    if (state.tab === "admin") {
      if (admin) loadAdminReports();
      else setReportTab("submit");
    }
    if (state.tab === "all") {
      if (level5) loadAllReports();
      else setReportTab("submit");
    }
    if (state.tab === "recent") {
      if (recent && el.reportTabRecent) loadRecentRejections();
      else setReportTab("submit");
    }
  }

  function showLoggedOut() {
    state.account = null;
    updateHeader(null);
    el.reportTabAdmin.hidden = true;
    el.reportTabAll.hidden = true;
    if (el.reportTabRecent) el.reportTabRecent.hidden = true;
    el.reportTabs.classList.remove("is-admin");
    el.reportTabs.classList.remove("is-level5");
    updateReportTabLayout();
    clearForm();
    setLoading(false);
    showLoginPrompt(
      "提交举报前请先登录",
      "举报会以你的成员身份提交，方便后续核实与反馈。",
      true,
      false
    );
    if (state.tab === "mine") refreshMineView();
    if (state.tab === "admin") setReportTab("submit");
    if (state.tab === "all") setReportTab("submit");
    if (state.tab === "recent") setReportTab("submit");
  }

  /* ---------- 举报 / 查询切换 ---------- */
  function updateReportTabLayout() {
    if (!el.reportTabs) return;
    const tabs = [
      [el.reportTabSubmit, "submit"],
      [el.reportTabQuery, "query"],
      [el.reportTabMine, "mine"],
      [el.reportTabAdmin, "admin"],
      [el.reportTabAll, "all"],
      [el.reportTabRecent, "recent"],
    ].filter(function (item) {
      return item[0] && !item[0].hidden;
    });
    const count = Math.max(1, tabs.length);
    const index = Math.max(
      0,
      tabs.findIndex(function (item) {
        return item[1] === state.tab;
      })
    );
    el.reportTabs.style.setProperty("--report-tab-count", String(count));
    el.reportTabs.style.setProperty("--report-tab-index", String(index));
  }

  function setReportTab(tab) {
    let next =
      tab === "query" ? "query" :
      tab === "mine" ? "mine" :
      tab === "admin" ? "admin" :
      tab === "all" ? "all" :
      tab === "recent" ? "recent" :
      "submit";
    if (next === "admin" && !(state.account && state.account.isAdmin)) next = "submit";
    if (next === "all" && !(state.account && Number(state.account.roleLevel || 0) >= 5)) next = "submit";
    if (next === "recent" && !(state.account && Number(state.account.roleLevel || 0) >= 4)) next = "submit";
    state.tab = next;
    if (state.tab !== "submit") hideReportedResults();
    el.reportTabs.dataset.mode = state.tab;
    el.reportTabSubmit.setAttribute("aria-selected", String(state.tab === "submit"));
    el.reportTabQuery.setAttribute("aria-selected", String(state.tab === "query"));
    el.reportTabMine.setAttribute("aria-selected", String(state.tab === "mine"));
    el.reportTabAdmin.setAttribute("aria-selected", String(state.tab === "admin"));
    el.reportTabAll.setAttribute("aria-selected", String(state.tab === "all"));
    if (el.reportTabRecent) {
      el.reportTabRecent.setAttribute("aria-selected", String(state.tab === "recent"));
    }
    el.reportSubmitView.hidden = state.tab !== "submit";
    el.reportQueryView.hidden = state.tab !== "query";
    el.reportMineView.hidden = state.tab !== "mine";
    el.reportAdminView.hidden = state.tab !== "admin";
    el.reportAllView.hidden = state.tab !== "all";
    if (el.reportRecentView) el.reportRecentView.hidden = state.tab !== "recent";
    if (state.tab === "mine") refreshMineView();
    if (state.tab === "admin") loadAdminReports();
    if (state.tab === "all") loadAllReports();
    if (state.tab === "recent") loadRecentRejections();
    updateReportTabLayout();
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

  /* ---------- 管理员举报受理 ---------- */
  function isAdminAccount(account) {
    return Boolean(account && account.isAdmin);
  }

  function clearAdminReportAlert() {
    el.adminReportAlert.hidden = true;
    el.adminReportAlertText.textContent = "";
  }

  function showAdminReportAlert(message) {
    el.adminReportAlertText.textContent = message;
    el.adminReportAlert.hidden = false;
  }

  function setAdminActionBusy(busy) {
    state.adminActionBusy = Boolean(busy);
    if (!el.adminReportList) return;
    el.adminReportList.querySelectorAll("button, textarea").forEach(function (node) {
      node.disabled = state.adminActionBusy;
    });
  }

  function setAllReportActionBusy(busy) {
    state.allReportActionBusy = Boolean(busy);
    if (!el.allReportList) return;
    el.allReportList.querySelectorAll("button, textarea").forEach(function (node) {
      node.disabled = state.allReportActionBusy;
    });
  }

  function createRejectToggle(report) {
    const reject = makeNode("button", "btn btn-danger report-admin-action", "驳回");
    reject.type = "button";
    reject.setAttribute("data-admin-action", "reject");
    reject.setAttribute("data-report-id", report.id || "");
    return reject;
  }

  function createRejectPanel(report) {
    const panel = makeNode("div", "report-reject-panel");
    panel.hidden = true;
    const label = makeNode("label", "", "驳回原因");
    const textareaId = "adminReject-" + (report.id || "");
    label.htmlFor = textareaId;
    const textarea = document.createElement("textarea");
    textarea.id = textareaId;
    textarea.rows = 2;
    textarea.maxLength = 300;
    textarea.placeholder = "填写驳回原因（必填，最多 300 字）";
    const actions = makeNode("div", "report-admin-actions");
    const confirm = makeNode("button", "btn btn-danger report-admin-action", "确认驳回");
    confirm.type = "button";
    confirm.setAttribute("data-admin-action", "reject-confirm");
    confirm.setAttribute("data-report-id", report.id || "");
    const cancel = makeNode("button", "btn btn-outline report-admin-action", "取消");
    cancel.type = "button";
    cancel.setAttribute("data-admin-action", "reject-cancel");
    cancel.setAttribute("data-report-id", report.id || "");
    actions.append(confirm, cancel);
    panel.append(label, textarea, actions);
    return panel;
  }

  function createAdminReportCard(report) {
    const status = reportStatusValue(report);
    const statusLabel = reportStatusLabels[status];
    const card = makeNode("article", "admin-report" + (status === 1 ? " is-processing" : ""));

    const head = makeNode("div", "admin-report-head");
    head.appendChild(makeNode("code", "admin-report-id", report.id || "—"));
    const meta = makeNode("div", "admin-report-meta");
    meta.appendChild(makeNode("span", "query-status status-" + status, statusLabel));
    meta.appendChild(makeNode("span", "admin-report-time", formatDateTime(report.createdAt)));
    head.appendChild(meta);

    const target = makeNode("div", "admin-report-target");
    const name = makeNode(
      "strong",
      "",
      report.reportedDisplayName || report.reportedUsername || report.reportedId || "未知成员"
    );
    target.appendChild(name);
    if (report.reportedUsername) {
      target.appendChild(makeNode("span", "mono", "@" + report.reportedUsername));
    }
    if (report.reportedUid) {
      target.appendChild(makeNode("span", "mono", "UID " + report.reportedUid));
    }
    target.appendChild(makeNode("span", "admin-report-role", report.reportedRole || "游客"));

    const filled = makeNode("p", "admin-report-filled", "举报填写：" + (report.reportedId || "—"));
    const details = makeNode("p", "admin-report-details", report.details || "（未填写举报详情）");
    card.append(head, target, filled, details);
    if (status === 0 && report.previousHandler) {
      card.appendChild(
        makeNode("p", "admin-report-filled", "原处理人：" + report.previousHandler)
      );
    }

    if (status === 0) {
      const actions = makeNode("div", "report-admin-actions");
      const accept = makeNode("button", "btn btn-primary report-admin-action", "受理");
      accept.type = "button";
      accept.setAttribute("data-admin-action", "accept");
      accept.setAttribute("data-report-id", report.id || "");
      actions.append(accept, createRejectToggle(report));
      card.appendChild(actions);
      card.appendChild(createRejectPanel(report));
      return card;
    }

    if (status === 1) {
      const handler = makeNode(
        "p",
        "admin-report-filled",
        "处理人：" + (report.handler || "Server Console Forcely")
      );
      const feedback = makeNode("div", "report-admin-feedback");
      const feedbackId = "adminFeedback-" + report.id;
      const label = makeNode("label", "", "处理反馈");
      label.htmlFor = feedbackId;
      const textarea = document.createElement("textarea");
      textarea.id = feedbackId;
      textarea.rows = 3;
      textarea.maxLength = 300;
      textarea.placeholder = "填写处理反馈（选填，最多 300 字）";
      textarea.value = report.result || "";
      feedback.append(label, textarea);

      const actions = makeNode("div", "report-admin-actions");
      const complete = makeNode("button", "btn btn-primary report-admin-action", "处理完毕");
      complete.type = "button";
      complete.setAttribute("data-admin-action", "complete");
      complete.setAttribute("data-report-id", report.id || "");
      actions.append(complete, createRejectToggle(report));
      card.append(handler, feedback, actions);
      card.appendChild(createRejectPanel(report));
    }
    return card;
  }

  function updateAdminReportTabs() {
    if (!el.adminReportTabs) return;
    el.adminReportTabs.querySelectorAll("[data-admin-report-tab]").forEach(function (button) {
      const active = button.getAttribute("data-admin-report-tab") === state.adminReportTab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function setAdminReportTab(tab) {
    state.adminReportTab = tab === "processing" ? "processing" : "new";
    updateAdminReportTabs();
    if (!state.adminLoading) renderAdminReports(state.adminReports);
  }

  function isOwnProcessingReport(report) {
    return (
      reportStatusValue(report) === 1 &&
      Boolean(state.account) &&
      String(report.acceptedBy || "") === String(state.account.id || "")
    );
  }

  function renderAdminReports(reports) {
    const list = Array.isArray(reports) ? reports : [];
    state.adminReports = list;
    updateAdminReportTabs();
    const pending = list.filter(function (report) {
      return reportStatusValue(report) === 0;
    }).length;
    const processing = list.filter(isOwnProcessingReport).length;
    if (el.adminReportNewCount) el.adminReportNewCount.textContent = String(pending);
    if (el.adminReportProcessingCount) {
      el.adminReportProcessingCount.textContent = String(processing);
    }
    const activeIsNew = state.adminReportTab === "new";
    const filtered = list.filter(function (report) {
      return activeIsNew
        ? reportStatusValue(report) === 0
        : isOwnProcessingReport(report);
    });
    el.adminReportList.replaceChildren();
    if (!filtered.length) {
      el.adminReportCount.textContent = activeIsNew
        ? "新的受理 0 条"
        : "处理中 0 条";
      el.adminReportEmpty.textContent = activeIsNew
        ? "当前没有新的可受理举报。"
        : "当前没有处理中的举报。";
      el.adminReportEmpty.hidden = false;
      el.adminReportList.hidden = true;
      return;
    }
    el.adminReportCount.textContent = activeIsNew
      ? "新的受理 " + filtered.length + " 条"
      : "处理中 " + filtered.length + " 条";
    filtered.forEach(function (report) {
      el.adminReportList.appendChild(createAdminReportCard(report));
    });
    el.adminReportEmpty.hidden = true;
    el.adminReportList.hidden = false;
  }

  function loadAdminReports(preserveAlert) {
    if (!isAdminAccount(state.account) || state.adminLoading) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminPendingReports !== "function") {
      showAdminReportAlert("举报受理功能还没有加载好，请刷新页面后再试。");
      return;
    }
    state.adminLoading = true;
    el.adminReportRefresh.disabled = true;
    el.adminReportCount.textContent = "正在读取…";
    el.adminReportEmpty.hidden = true;
    el.adminReportList.hidden = true;
    if (preserveAlert !== true) clearAdminReportAlert();
    Promise.resolve(AuthAPI.adminPendingReports())
      .then(function (reports) {
        state.adminLoading = false;
        el.adminReportRefresh.disabled = false;
        markServiceOnline();
        renderAdminReports(reports);
      })
      .catch(function (error) {
        state.adminLoading = false;
        el.adminReportRefresh.disabled = false;
        el.adminReportCount.textContent = "—";
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        const message = error && error.message ? error.message : "读取举报失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showAdminReportAlert(message);
      });
  }

  function submitAdminFinalize(reportId, action, result) {
    setAdminActionBusy(true);
    Promise.resolve(AuthAPI.adminFinalizeReport(reportId, action, result))
      .then(function () {
        markServiceOnline();
        setAdminActionBusy(false);
        renderAdminReports(
          state.adminReports.filter(function (report) {
            return report.id !== reportId;
          })
        );
        showToast(action === "reject" ? "举报已驳回。" : "举报已处理完毕。", "success");
      })
      .catch(function (error) {
        setAdminActionBusy(false);
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        if (error && error.code === "REPORT_STATE") {
          showAdminReportAlert("这条举报的状态已经变化，列表已刷新。");
          loadAdminReports(true);
          return;
        }
        const message = error && error.message ? error.message : "处理失败，请稍后再试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showAdminReportAlert(message);
      });
  }

  function handleAdminReportClick(event) {
    const button = event.target.closest("[data-admin-action]");
    if (!button || state.adminActionBusy) return;
    const action = button.getAttribute("data-admin-action");
    const reportId = button.getAttribute("data-report-id");
    if (!reportId) return;
    const card = button.closest(".admin-report");

    if (action === "reject") {
      const panel = card ? card.querySelector(".report-reject-panel") : null;
      if (!panel) return;
      panel.hidden = false;
      const textarea = panel.querySelector("textarea");
      if (textarea) textarea.focus();
      return;
    }
    if (action === "reject-cancel") {
      const panel = card ? card.querySelector(".report-reject-panel") : null;
      if (panel) {
        panel.hidden = true;
        const textarea = panel.querySelector("textarea");
        if (textarea) textarea.value = "";
      }
      return;
    }
    clearAdminReportAlert();

    if (action === "reject-confirm") {
      if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminFinalizeReport !== "function") {
        showAdminReportAlert("举报处理功能还没有加载好，请刷新页面后再试。");
        return;
      }
      const panel = card ? card.querySelector(".report-reject-panel") : null;
      const textarea = panel ? panel.querySelector("textarea") : null;
      const reason = textarea ? textarea.value.trim() : "";
      if (!reason) {
        showAdminReportAlert("请填写驳回原因。");
        if (textarea) textarea.focus();
        return;
      }
      if (charLength(reason) > 300) {
        showAdminReportAlert("驳回原因不能超过 300 个字。");
        return;
      }
      submitAdminFinalize(reportId, "reject", reason);
      return;
    }

    if (action === "accept") {
      if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminAcceptReport !== "function") {
        showAdminReportAlert("举报受理功能还没有加载好，请刷新页面后再试。");
        return;
      }
      setAdminActionBusy(true);
      Promise.resolve(AuthAPI.adminAcceptReport(reportId))
        .then(function (updated) {
          markServiceOnline();
          const list = state.adminReports.map(function (report) {
            return report.id === reportId ? Object.assign({}, report, updated || {}) : report;
          });
          setAdminActionBusy(false);
          renderAdminReports(list);
          showToast("举报已受理，可在“处理中”查看。", "success");
        })
        .catch(function (error) {
          setAdminActionBusy(false);
          if (error && error.code === "UNAUTHENTICATED") {
            markServiceOnline();
            showLoggedOut();
            return;
          }
          if (error && error.code === "REPORT_STATE") {
            showAdminReportAlert("这条举报已被其他管理员受理，或状态已经变化，列表已刷新。");
            loadAdminReports(true);
            return;
          }
          const message = error && error.message ? error.message : "受理失败，请稍后再试。";
          if (isConnectionError(error)) markServiceIssue(message);
          showAdminReportAlert(message);
        });
      return;
    }

    if (action !== "complete") return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminFinalizeReport !== "function") {
      showAdminReportAlert("举报处理功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const textarea = card ? card.querySelector(".report-admin-feedback textarea") : null;
    const result = textarea ? textarea.value.trim() : "";
    if (charLength(result) > 300) {
      showAdminReportAlert("处理反馈不能超过 300 个字。");
      return;
    }
    submitAdminFinalize(reportId, "complete", result);
  }

  /* ---------- 5 级权限：所有举报 ---------- */
  function clearAllReportAlert() {
    el.allReportAlert.hidden = true;
    el.allReportAlertText.textContent = "";
  }

  function showAllReportAlert(message) {
    el.allReportAlertText.textContent = message;
    el.allReportAlert.hidden = false;
  }

  function updateAllReportTabs() {
    if (!el.allReportTabs) return;
    el.allReportTabs.querySelectorAll("[data-all-report-tab]").forEach(function (button) {
      const active = button.getAttribute("data-all-report-tab") === state.allReportTab;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function setAllReportTab(tab) {
    state.allReportTab =
      tab === "processing" ? "processing" : tab === "finalized" ? "finalized" : "pending";
    updateAllReportTabs();
    if (!state.allReportsLoading) renderAllReports(state.allReports);
  }

  function allReportMatchesTab(report, tab) {
    const status = reportStatusValue(report);
    if (tab === "pending") return status === 0;
    if (tab === "processing") return status === 1;
    return status === 2 || status === 3;
  }

  function createAllReportPerson(label, person, fallbackText) {
    const box = makeNode("div", "all-report-person");
    box.appendChild(makeNode("span", "all-report-person-label", label));
    const data = person || {};
    const name = data.displayName || data.username || fallbackText || "未知成员";
    if (data.uid) {
      const link = makeNode("a", "all-report-person-link", name);
      link.href = "/" + encodeURIComponent(data.uid);
      box.appendChild(link);
    } else {
      box.appendChild(makeNode("span", "all-report-person-name", name));
    }
    const meta = [];
    if (data.username) meta.push("@" + data.username);
    if (data.uid) meta.push("UID " + data.uid);
    if (meta.length) {
      box.appendChild(makeNode("span", "all-report-person-meta", meta.join(" · ")));
    }
    return box;
  }

  function createAllReportField(label, value) {
    const field = makeNode("div", "all-report-field");
    field.appendChild(makeNode("span", "all-report-field-label", label));
    field.appendChild(makeNode("p", "all-report-field-value", value));
    return field;
  }

  function createAllReportCard(report) {
    const status = reportStatusValue(report);
    const card = makeNode("article", "admin-report all-report");
    const head = makeNode("div", "admin-report-head");
    head.append(
      makeNode("span", "query-status status-" + status, reportStatusLabels[status]),
      makeNode("span", "admin-report-time", formatDateTime(report.createdAt))
    );
    const persons = makeNode("div", "all-report-persons");
    persons.append(
      createAllReportPerson("举报人", report.reporter, "未知举报人"),
      createAllReportPerson("被举报人", report.reported, report.reportedId || "未知被举报人")
    );
    const fields = makeNode("div", "all-report-fields");
    fields.appendChild(createAllReportField("举报详情", report.details || "（无补充详情）"));
    if (status === 1) {
      fields.appendChild(
        createAllReportField("处理人", report.handler || "Server Console Forcely")
      );
    }
    if (status === 0 && report.previousHandler) {
      fields.appendChild(createAllReportField("原处理人", report.previousHandler));
    }
    if (status === 2 || status === 3) {
      fields.appendChild(
        createAllReportField("反馈", report.result || "处理人未设置反馈")
      );
    }
    card.append(head, persons, fields);
    if (status === 0) {
      const actions = makeNode("div", "report-admin-actions");
      const accept = makeNode("button", "btn btn-primary report-admin-action", "受理");
      accept.type = "button";
      accept.setAttribute("data-all-report-action", "accept");
      accept.setAttribute("data-report-id", report.id || "");
      actions.appendChild(accept);
      card.appendChild(actions);
    } else if (status === 1) {
      const feedback = makeNode("div", "report-admin-feedback all-report-feedback");
      const feedbackId = "allFeedback-" + (report.id || "");
      const label = makeNode("label", "", "处理反馈");
      label.htmlFor = feedbackId;
      const textarea = document.createElement("textarea");
      textarea.id = feedbackId;
      textarea.rows = 3;
      textarea.maxLength = 300;
      textarea.placeholder = "填写处理反馈（选填，最多 300 字）";
      textarea.value = report.result || "";
      feedback.append(label, textarea);

      const actions = makeNode("div", "report-admin-actions");
      const close = makeNode("button", "btn btn-primary report-admin-action", "关闭举报");
      close.type = "button";
      close.setAttribute("data-all-report-action", "complete");
      close.setAttribute("data-report-id", report.id || "");
      actions.appendChild(close);
      card.append(feedback, actions);
    }
    return card;
  }

  function renderAllReports(reports) {
    const list = Array.isArray(reports) ? reports : [];
    state.allReports = list;
    updateAllReportTabs();
    const counts = { pending: 0, processing: 0, finalized: 0 };
    list.forEach(function (report) {
      const status = reportStatusValue(report);
      if (status === 0) counts.pending += 1;
      else if (status === 1) counts.processing += 1;
      else counts.finalized += 1;
    });
    if (el.allReportPendingCount) el.allReportPendingCount.textContent = String(counts.pending);
    if (el.allReportProcessingCount) {
      el.allReportProcessingCount.textContent = String(counts.processing);
    }
    if (el.allReportFinalizedCount) {
      el.allReportFinalizedCount.textContent = String(counts.finalized);
    }
    const filtered = list.filter(function (report) {
      return allReportMatchesTab(report, state.allReportTab);
    });
    el.allReportList.replaceChildren();
    if (!filtered.length) {
      el.allReportCount.textContent = "当前分类 0 条";
      el.allReportEmpty.textContent = "当前分类没有举报记录。";
      el.allReportEmpty.hidden = false;
      el.allReportList.hidden = true;
      return;
    }
    el.allReportCount.textContent = "当前分类 " + filtered.length + " 条";
    filtered.forEach(function (report) {
      el.allReportList.appendChild(createAllReportCard(report));
    });
    el.allReportEmpty.hidden = true;
    el.allReportList.hidden = false;
  }

  function loadAllReports() {
    if (
      !state.account ||
      Number(state.account.roleLevel || 0) < 5 ||
      state.allReportsLoading
    ) {
      return;
    }
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getAllReports !== "function") {
      showAllReportAlert("所有举报功能还没有加载好，请刷新页面后再试。");
      return;
    }
    state.allReportsLoading = true;
    el.allReportRefresh.disabled = true;
    el.allReportCount.textContent = "正在读取…";
    el.allReportEmpty.hidden = true;
    el.allReportList.hidden = true;
    clearAllReportAlert();
    Promise.resolve(AuthAPI.getAllReports())
      .then(function (reports) {
        state.allReportsLoading = false;
        el.allReportRefresh.disabled = false;
        markServiceOnline();
        renderAllReports(reports);
      })
      .catch(function (error) {
        state.allReportsLoading = false;
        el.allReportRefresh.disabled = false;
        el.allReportCount.textContent = "—";
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        const message = error && error.message ? error.message : "读取所有举报失败，请稍后重试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showAllReportAlert(message);
      });
  }

  function handleAllReportError(error, actionLabel) {
    if (error && error.code === "UNAUTHENTICATED") {
      markServiceOnline();
      showLoggedOut();
      return;
    }
    if (error && error.code === "REPORT_STATE") {
      showAllReportAlert("这条举报的状态已经变化，列表已刷新。");
      loadAllReports();
      return;
    }
    const message =
      error && error.message ? error.message : actionLabel + "失败，请稍后再试。";
    if (isConnectionError(error)) markServiceIssue(message);
    showAllReportAlert(message);
  }

  function handleAllReportClick(event) {
    const button = event.target.closest("[data-all-report-action]");
    if (!button || state.allReportActionBusy) return;
    const action = button.getAttribute("data-all-report-action");
    const reportId = button.getAttribute("data-report-id");
    if (!reportId) return;
    clearAllReportAlert();

    if (action === "accept") {
      if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminAcceptReport !== "function") {
        showAllReportAlert("举报受理功能还没有加载好，请刷新页面后再试。");
        return;
      }
      setAllReportActionBusy(true);
      Promise.resolve(AuthAPI.adminAcceptReport(reportId))
        .then(function (updated) {
          markServiceOnline();
          setAllReportActionBusy(false);
          const list = state.allReports.map(function (report) {
            return report.id === reportId ? Object.assign({}, report, updated || {}) : report;
          });
          renderAllReports(list);
          showToast("举报已受理，可在“处理中”查看。", "success");
        })
        .catch(function (error) {
          setAllReportActionBusy(false);
          handleAllReportError(error, "受理");
        });
      return;
    }

    if (action !== "complete") return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminFinalizeReport !== "function") {
      showAllReportAlert("举报关闭功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const card = button.closest(".admin-report");
    const textarea = card ? card.querySelector(".all-report-feedback textarea") : null;
    const result = textarea ? textarea.value.trim() : "";
    if (charLength(result) > 300) {
      showAllReportAlert("处理反馈不能超过 300 个字。");
      return;
    }
    setAllReportActionBusy(true);
    Promise.resolve(AuthAPI.adminFinalizeReport(reportId, "complete", result))
      .then(function (updated) {
        markServiceOnline();
        setAllReportActionBusy(false);
        const list = state.allReports.map(function (report) {
          return report.id === reportId ? Object.assign({}, report, updated || {}) : report;
        });
        renderAllReports(list);
        showToast("举报已关闭。", "success");
      })
      .catch(function (error) {
        setAllReportActionBusy(false);
        handleAllReportError(error, "关闭");
      });
  }

  function clearRecentRejectionsAlert() {
    if (!el.recentRejectionsAlert) return;
    el.recentRejectionsAlert.hidden = true;
    el.recentRejectionsAlertText.textContent = "";
  }

  function showRecentRejectionsAlert(message) {
    if (!el.recentRejectionsAlert) return;
    el.recentRejectionsAlertText.textContent = message;
    el.recentRejectionsAlert.hidden = false;
  }

  function createRecentRejectionCard(report) {
    const card = makeNode("article", "admin-report all-report recent-rejection");
    const head = makeNode("div", "admin-report-head");
    head.append(
      makeNode("span", "query-status status-3", "驳回"),
      makeNode("span", "admin-report-time", formatDateTime(report.rejectedAt || report.createdAt))
    );
    const persons = makeNode("div", "all-report-persons");
    persons.append(
      createAllReportPerson("举报人", report.reporter, "未知举报人"),
      createAllReportPerson("被举报人", report.reported, report.reportedId || "未知被举报人")
    );
    const fields = makeNode("div", "all-report-fields");
    fields.appendChild(createAllReportField("举报详情", report.details || "（无补充详情）"));
    fields.appendChild(createAllReportField("处理人", report.handler || "Server Console Forcely"));
    fields.appendChild(createAllReportField("驳回原因", report.result || "未填写驳回原因"));
    const actions = makeNode("div", "report-admin-actions");
    const reopen = makeNode("button", "btn btn-outline report-admin-action", "打回");
    reopen.type = "button";
    reopen.setAttribute("data-recent-action", "reopen");
    reopen.setAttribute("data-report-id", report.id || "");
    actions.appendChild(reopen);
    fields.appendChild(actions);
    card.append(head, persons, fields);
    return card;
  }

  function renderRecentRejections(reports) {
    const list = Array.isArray(reports) ? reports : [];
    state.recentRejections = list;
    if (el.recentRejectionsList) el.recentRejectionsList.replaceChildren();
    if (!el.recentRejectionsList) return;
    if (!list.length) {
      el.recentRejectionsCount.textContent = "近 3 天 0 条";
      el.recentRejectionsEmpty.hidden = false;
      el.recentRejectionsList.hidden = true;
      return;
    }
    el.recentRejectionsCount.textContent = "近 3 天 " + list.length + " 条";
    list.forEach(function (report) {
      el.recentRejectionsList.appendChild(createRecentRejectionCard(report));
    });
    el.recentRejectionsEmpty.hidden = true;
    el.recentRejectionsList.hidden = false;
  }

  function setRecentActionBusy(busy) {
    state.recentActionBusy = Boolean(busy);
    if (!el.recentRejectionsList) return;
    el.recentRejectionsList.querySelectorAll("button").forEach(function (node) {
      node.disabled = state.recentActionBusy;
    });
  }

  function handleRecentRejectionClick(event) {
    const button = event.target.closest("[data-recent-action]");
    if (!button || state.recentActionBusy) return;
    const action = button.getAttribute("data-recent-action");
    const reportId = button.getAttribute("data-report-id");
    if (action !== "reopen" || !reportId) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminReopenReport !== "function") {
      showRecentRejectionsAlert("打回功能还没有加载好，请刷新页面后再试。");
      return;
    }
    if (!window.confirm("确定打回这条举报吗？驳回信息会被清除，举报将重新进入未处理。")) {
      return;
    }
    clearRecentRejectionsAlert();
    setRecentActionBusy(true);
    Promise.resolve(AuthAPI.adminReopenReport(reportId))
      .then(function () {
        setRecentActionBusy(false);
        state.recentRejections = state.recentRejections.filter(function (report) {
          return report.id !== reportId;
        });
        renderRecentRejections(state.recentRejections);
        showToast("举报已打回，已重新进入未处理。", "success");
      })
      .catch(function (error) {
        setRecentActionBusy(false);
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        if (error && error.code === "REPORT_STATE") {
          showRecentRejectionsAlert("这条举报已经不在驳回状态，列表已刷新。");
          loadRecentRejections();
          return;
        }
        const message = error && error.message ? error.message : "打回失败，请稍后重试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showRecentRejectionsAlert(message);
      });
  }

  function loadRecentRejections() {
    if (
      !state.account ||
      Number(state.account.roleLevel || 0) < 4 ||
      state.recentRejectionsLoading
    ) {
      return;
    }
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getRecentRejections !== "function") {
      showRecentRejectionsAlert("近期驳回功能还没有加载好，请刷新页面后再试。");
      return;
    }
    state.recentRejectionsLoading = true;
    if (el.recentRejectionsRefresh) el.recentRejectionsRefresh.disabled = true;
    el.recentRejectionsCount.textContent = "正在读取…";
    el.recentRejectionsEmpty.hidden = true;
    el.recentRejectionsList.hidden = true;
    clearRecentRejectionsAlert();
    Promise.resolve(AuthAPI.getRecentRejections())
      .then(function (reports) {
        state.recentRejectionsLoading = false;
        el.recentRejectionsRefresh.disabled = false;
        markServiceOnline();
        renderRecentRejections(reports);
      })
      .catch(function (error) {
        state.recentRejectionsLoading = false;
        el.recentRejectionsRefresh.disabled = false;
        el.recentRejectionsCount.textContent = "—";
        if (error && error.code === "UNAUTHENTICATED") {
          markServiceOnline();
          showLoggedOut();
          return;
        }
        const message =
          error && error.message ? error.message : "读取近期驳回失败，请稍后重试。";
        if (isConnectionError(error)) markServiceIssue(message);
        showRecentRejectionsAlert(message);
      });
  }

  async function checkSession() {
    if (state.checking) return;
    state.checking = true;
    el.reportLoading.hidden = false;
    el.reportLoginPrompt.hidden = true;
    el.reportFormWrap.hidden = true;
    el.reportRetry.disabled = true;

    const cached =
      typeof AuthAPI.getCachedAccount === "function"
        ? AuthAPI.getCachedAccount()
        : null;
    if (cached) showReportForm(cached);

    try {
      const account = await AuthAPI.me();
      markServiceOnline();
      if (account) {
        showReportForm(account);
      } else {
        showLoggedOut();
      }
    } catch (error) {
      if (cached) {
        markServiceIssue("暂时无法确认登录状态，正在使用本地缓存。");
        return;
      }
      state.account = null;
      updateHeader(null);
      el.reportTabAdmin.hidden = true;
      el.reportTabAll.hidden = true;
      if (el.reportTabRecent) el.reportTabRecent.hidden = true;
      el.reportTabs.classList.remove("is-admin");
      el.reportTabs.classList.remove("is-level5");
      updateReportTabLayout();
      if (state.tab === "admin" || state.tab === "all" || state.tab === "recent") {
        setReportTab("submit");
      }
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
      setInputError("reportedId", "请从搜索结果中选择被举报成员。");
      firstInvalid = el.reportedSearch;
    } else if (!reportIdPattern.test(reportedId)) {
      setInputError("reportedId", "被举报成员无效，请重新搜索并选择。");
      firstInvalid = el.reportedSearch;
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
        resetReportedSearch();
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
        el.reportedSearch.focus();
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
    el.adminReportRefresh.addEventListener("click", loadAdminReports);
    el.adminReportList.addEventListener("click", handleAdminReportClick);
    if (el.adminReportTabs) {
      el.adminReportTabs.addEventListener("click", function (event) {
        const button = event.target.closest("[data-admin-report-tab]");
        if (!button) return;
        setAdminReportTab(button.getAttribute("data-admin-report-tab"));
      });
    }
    if (el.allReportRefresh) el.allReportRefresh.addEventListener("click", loadAllReports);
    if (el.allReportList) el.allReportList.addEventListener("click", handleAllReportClick);
    if (el.recentRejectionsRefresh) {
      el.recentRejectionsRefresh.addEventListener("click", loadRecentRejections);
    }
    if (el.recentRejectionsList) {
      el.recentRejectionsList.addEventListener("click", handleRecentRejectionClick);
    }
    if (el.allReportTabs) {
      el.allReportTabs.addEventListener("click", function (event) {
        const button = event.target.closest("[data-all-report-tab]");
        if (!button) return;
        setAllReportTab(button.getAttribute("data-all-report-tab"));
      });
    }

    el.reportedSearch.addEventListener("input", handleReportedSearchInput);
    el.reportedSearch.addEventListener("keydown", handleReportedSearchKeydown);
    el.reportedSearchResults.addEventListener("click", handleReportedResultClick);
    el.reportedSearchClear.addEventListener("click", handleReportedSearchClear);
    el.reportDetails.addEventListener("input", function () {
      clearInputError("reportDetails");
      clearFeedback();
    });
    document.addEventListener("click", function (event) {
      if (!el.reportField.contains(event.target)) hideReportedResults();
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
