(function () {
  "use strict";

  const el = {
    topbar: document.getElementById("topbar"),
    navUser: document.getElementById("navUser"),
    navLogout: document.getElementById("navLogout"),
    memberSearch: document.getElementById("memberSearch"),
    memberSearchInput: document.getElementById("memberSearchInput"),
    memberSearchResults: document.getElementById("memberSearchResults"),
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
    adminPanel: document.getElementById("adminPanel"),
    adminSearchForm: document.getElementById("adminSearchForm"),
    adminSearchInput: document.getElementById("adminSearchInput"),
    adminSearchSubmit: document.getElementById("adminSearchSubmit"),
    adminSearchStatus: document.getElementById("adminSearchStatus"),
    adminSearchResults: document.getElementById("adminSearchResults"),
    adminRegisterForm: document.getElementById("adminRegisterForm"),
    adminRegisterUsername: document.getElementById("adminRegisterUsername"),
    adminRegisterDisplayName: document.getElementById("adminRegisterDisplayName"),
    adminRegisterPassword: document.getElementById("adminRegisterPassword"),
    adminRegisterSubmit: document.getElementById("adminRegisterSubmit"),
    adminRegisterStatus: document.getElementById("adminRegisterStatus"),
    adminBanForm: document.getElementById("adminBanForm"),
    adminBanField: document.getElementById("adminBanField"),
    adminBanSearch: document.getElementById("adminBanSearch"),
    adminBanSearchResults: document.getElementById("adminBanSearchResults"),
    adminBanSelectedRow: document.getElementById("adminBanSelectedRow"),
    adminBanSelected: document.getElementById("adminBanSelected"),
    adminBanSearchClear: document.getElementById("adminBanSearchClear"),
    adminBanError: document.getElementById("adminBanError"),
    adminBanIdentifier: document.getElementById("adminBanIdentifier"),
    adminBanDuration: document.getElementById("adminBanDuration"),
    adminBanUnit: document.getElementById("adminBanUnit"),
    adminBanSubmit: document.getElementById("adminBanSubmit"),
    adminBanStatus: document.getElementById("adminBanStatus"),
    adminBanResult: document.getElementById("adminBanResult"),
    redeemCard: document.getElementById("redeemCard"),
    redeemForm: document.getElementById("redeemForm"),
    redeemCodeInput: document.getElementById("redeemCodeInput"),
    redeemSubmit: document.getElementById("redeemSubmit"),
    redeemStatus: document.getElementById("redeemStatus"),
    cdkCreateCard: document.getElementById("cdkCreateCard"),
    createCdkButton: document.getElementById("createCdkButton"),
    cdkCreateResult: document.getElementById("cdkCreateResult"),
    cdkCodeText: document.getElementById("cdkCodeText"),
    copyCdkButton: document.getElementById("copyCdkButton"),
    cdkCreateStatus: document.getElementById("cdkCreateStatus"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    checking: false,
    loggingOut: false,
    cdkBusy: false,
    memberSearchTimer: null,
    memberSearchSeq: 0,
    memberSearchResults: [],
    banSearchTimer: null,
    banSearchSeq: 0,
    banSearchResults: [],
    banSelectedMember: null,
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
    if (window.MilkSecUserChip) window.MilkSecUserChip.render(account || null);
  }

  function applyAccount(account) {
    state.account = account;
    const label = displayLabel(account);
    const roleLevel = Number(account.roleLevel);
    if (el.adminPanel) el.adminPanel.hidden = !(account && account.isAdmin);
    if (!account || !account.isAdmin) clearAdminUi();
    if (el.redeemCard) el.redeemCard.hidden = roleLevel !== 0;
    if (roleLevel !== 0) {
      if (el.redeemForm) el.redeemForm.reset();
      setAdminStatus(el.redeemStatus, "", "");
      setFormBusy(el.redeemForm, false);
      if (el.redeemSubmit) el.redeemSubmit.textContent = "转正";
    }
    if (el.cdkCreateCard) el.cdkCreateCard.hidden = !(roleLevel >= 3);
    if (roleLevel < 3) {
      state.cdkBusy = false;
      if (el.cdkCreateResult) el.cdkCreateResult.hidden = true;
      if (el.cdkCodeText) el.cdkCodeText.textContent = "";
      setAdminStatus(el.cdkCreateStatus, "", "");
      if (el.createCdkButton) el.createCdkButton.disabled = false;
    }
    const profileHref = account.uid ? "/" + encodeURIComponent(account.uid) : "index.html";
    el.consoleName.textContent = label;
    if (el.consoleIdentityName) el.consoleIdentityName.textContent = label;
    applyAvatarVisual(el.avatarEditButton, label, account.avatarUrl);
    el.avatarEditButton.setAttribute("href", profileHref);
    el.avatarEditButton.title = "查看我的主页";
    el.avatarEditButton.setAttribute("aria-label", "查看我的主页");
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
    if (el.adminPanel) el.adminPanel.hidden = true;
    setHeader(null);
  }

  function checkSession() {
    if (state.checking) return;
    const initial = window.__MILKSEC_ACCOUNT__;
    if (initial && typeof initial === "object" && initial.id && initial.username) {
      const fromCache = window.__MILKSEC_ACCOUNT_FROM_CACHE__ === true;
      try {
        delete window.__MILKSEC_ACCOUNT__;
        delete window.__MILKSEC_ACCOUNT_FROM_CACHE__;
      } catch (_) {
        window.__MILKSEC_ACCOUNT__ = null;
      }
      markServiceOnline();
      renderAccount(initial);
      el.consoleRetry.disabled = false;
      if (fromCache) {
        state.checking = true;
        Promise.resolve(AuthAPI.me())
          .then(function (account) {
            if (!account) {
              window.location.replace("login.html?next=index.html");
              return;
            }
            markServiceOnline();
            renderAccount(account);
          })
          .catch(function () {
            markServiceIssue("暂时无法确认登录状态，正在使用本地缓存。");
          })
          .then(function () {
            state.checking = false;
          });
      }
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
          window.location.replace("login.html?next=index.html");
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

  function setAdminStatus(node, message, tone) {
    if (!node) return;
    node.textContent = message || "";
    node.hidden = !message;
    node.classList.toggle("is-error", tone === "error");
    node.classList.toggle("is-success", tone === "success");
  }

  function setFormBusy(form, busy) {
    if (!form) return;
    Array.from(form.querySelectorAll("input, select, button")).forEach(function (node) {
      node.disabled = busy;
    });
    form.classList.toggle("is-busy", busy);
  }

  function clearAdminUi() {
    [
      [el.adminSearchStatus, el.adminSearchResults],
      [el.adminRegisterStatus, null],
      [el.adminBanStatus, el.adminBanResult],
    ].forEach(function (pair) {
      if (pair[0]) setAdminStatus(pair[0], "", "");
      if (pair[1]) pair[1].textContent = "";
    });
    [el.adminSearchForm, el.adminRegisterForm, el.adminBanForm].forEach(function (form) {
      setFormBusy(form, false);
    });
  }

  function createAdminField(labelText, value, mono) {
    const wrap = document.createElement("div");
    wrap.className = "admin-result-field";
    const dt = document.createElement("span");
    dt.textContent = labelText;
    const dd = document.createElement("strong");
    dd.textContent = value == null || value === "" ? "—" : String(value);
    if (mono) dd.className = "mono";
    wrap.appendChild(dt);
    wrap.appendChild(dd);
    return wrap;
  }

  function createAdminResult(account) {
    const card = document.createElement("article");
    card.className = "admin-result";

    const avatar = document.createElement("span");
    avatar.className = "admin-result-avatar";
    avatar.setAttribute("aria-hidden", "true");
    applyAvatarVisual(avatar, displayLabel(account), account.avatarUrl);

    const body = document.createElement("div");
    body.className = "admin-result-body";

    const head = document.createElement("div");
    head.className = "admin-result-head";
    const name = document.createElement("strong");
    name.className = "admin-result-name";
    name.textContent = displayLabel(account);
    head.appendChild(name);
    const badge = document.createElement("span");
    badge.className = "admin-ban-badge" + (account.isBanned ? " is-banned" : "");
    badge.textContent = account.isBanned
      ? "封禁至 " + formatDateTime(account.bannedUntil)
      : "正常";
    head.appendChild(badge);
    body.appendChild(head);

    const fields = document.createElement("div");
    fields.className = "admin-result-fields";
    fields.appendChild(createAdminField("用户名", account.username));
    fields.appendChild(createAdminField("昵称", displayLabel(account)));
    fields.appendChild(createAdminField("UID", account.uid, true));
    fields.appendChild(createAdminField("UUID", account.id, true));
    fields.appendChild(createAdminField("身份", account.role));
    body.appendChild(fields);

    const home = document.createElement("a");
    home.className = "admin-home-link";
    if (account.uid) {
      home.href = "/" + encodeURIComponent(account.uid);
      home.textContent = "查看主页 /" + account.uid;
    } else {
      home.textContent = "暂无主页";
      home.classList.add("is-disabled");
    }
    body.appendChild(home);

    card.appendChild(avatar);
    card.appendChild(body);
    return card;
  }

  function handleAdminSearch(event) {
    event.preventDefault();
    const query = el.adminSearchInput.value.trim();
    if (!query) {
      setAdminStatus(el.adminSearchStatus, "请输入昵称、用户名或 UID。", "error");
      return;
    }
    setAdminStatus(el.adminSearchStatus, "正在查询…", "");
    el.adminSearchResults.textContent = "";
    setFormBusy(el.adminSearchForm, true);
    Promise.resolve(AuthAPI.adminSearch(query))
      .then(function (accounts) {
        if (!accounts.length) {
          setAdminStatus(el.adminSearchStatus, "没有找到匹配的账号。", "");
          return;
        }
        setAdminStatus(el.adminSearchStatus, "找到 " + accounts.length + " 个账号。", "success");
        accounts.forEach(function (account) {
          el.adminSearchResults.appendChild(createAdminResult(account));
        });
      })
      .catch(function (error) {
        setAdminStatus(
          el.adminSearchStatus,
          error && error.message ? error.message : "查询失败，请稍后重试。",
          "error"
        );
      })
      .then(function () {
        setFormBusy(el.adminSearchForm, false);
      });
  }

  function handleAdminRegister(event) {
    event.preventDefault();
    const username = el.adminRegisterUsername.value.trim();
    const displayName = el.adminRegisterDisplayName.value.trim();
    const password = el.adminRegisterPassword.value;
    if (Array.from(username).length < 3 || Array.from(username).length > 24 || /\s/u.test(username)) {
      setAdminStatus(el.adminRegisterStatus, "用户名需要 3–24 位且不含空格。", "error");
      return;
    }
    if (Array.from(displayName).length < 1 || Array.from(displayName).length > 24) {
      setAdminStatus(el.adminRegisterStatus, "昵称需要 1–24 个字符。", "error");
      return;
    }
    if (Array.from(password).length < 6 || Array.from(password).length > 64) {
      setAdminStatus(el.adminRegisterStatus, "密码需要 6–64 位。", "error");
      return;
    }
    setAdminStatus(el.adminRegisterStatus, "正在创建账号…", "");
    setFormBusy(el.adminRegisterForm, true);
    Promise.resolve(AuthAPI.adminRegister(username, displayName, password))
      .then(function (user) {
        setAdminStatus(
          el.adminRegisterStatus,
          "账号已创建：" + displayLabel(user) + "（@" + user.username + "，UID " + user.uid + "）",
          "success"
        );
        el.adminRegisterForm.reset();
        showToast("账号已创建。", "success");
      })
      .catch(function (error) {
        setAdminStatus(
          el.adminRegisterStatus,
          error && error.message ? error.message : "创建失败，请稍后重试。",
          "error"
        );
      })
      .then(function () {
        setFormBusy(el.adminRegisterForm, false);
      });
  }

  function banMemberLabel(member) {
    const name = member.displayName || member.username || "成员";
    return name + "（@" + member.username + " · UID " + (member.uid || "—") + "）";
  }

  function clearBanSearchError() {
    if (!el.adminBanField || !el.adminBanError || !el.adminBanSearch) return;
    el.adminBanField.classList.remove("has-error");
    el.adminBanError.textContent = "";
    el.adminBanSearch.removeAttribute("aria-invalid");
  }

  function setBanSearchError(message) {
    if (!el.adminBanField || !el.adminBanError || !el.adminBanSearch) return;
    el.adminBanField.classList.add("has-error");
    el.adminBanError.textContent = message;
    el.adminBanSearch.setAttribute("aria-invalid", "true");
  }

  function hideBanSearchResults() {
    if (!el.adminBanSearchResults || !el.adminBanSearch) return;
    el.adminBanSearchResults.hidden = true;
    el.adminBanSearchResults.replaceChildren();
    el.adminBanSearch.setAttribute("aria-expanded", "false");
  }

  function showBanSearchMessage(message) {
    if (!el.adminBanSearchResults || !el.adminBanSearch) return;
    const item = document.createElement("li");
    item.className = "report-user-empty";
    item.textContent = message;
    el.adminBanSearchResults.replaceChildren(item);
    el.adminBanSearchResults.hidden = false;
    el.adminBanSearch.setAttribute("aria-expanded", "true");
  }

  function resetBanSearch() {
    state.banSearchSeq += 1;
    window.clearTimeout(state.banSearchTimer);
    state.banSearchTimer = null;
    state.banSearchResults = [];
    state.banSelectedMember = null;
    if (el.adminBanIdentifier) el.adminBanIdentifier.value = "";
    if (el.adminBanSearch) el.adminBanSearch.value = "";
    if (el.adminBanSelectedRow) el.adminBanSelectedRow.hidden = true;
    if (el.adminBanSelected) el.adminBanSelected.textContent = "";
    hideBanSearchResults();
    clearBanSearchError();
  }

  function renderBanSearchResults(accounts) {
    if (!el.adminBanSearchResults) return;
    if (!accounts.length) {
      showBanSearchMessage("没有找到匹配的成员。");
      return;
    }
    const fragment = document.createDocumentFragment();
    accounts.forEach(function (member) {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "report-user-option";
      button.setAttribute("data-ban-member-id", member.id || "");

      const avatar = document.createElement("span");
      avatar.className = "report-user-avatar";
      avatar.setAttribute("aria-hidden", "true");
      applyAvatarVisual(avatar, member.displayName || member.username || "M", member.avatarUrl);

      const main = document.createElement("span");
      main.className = "report-user-main";
      const name = document.createElement("span");
      name.className = "report-user-name";
      name.textContent = member.displayName || member.username || "成员";
      const meta = document.createElement("span");
      meta.className = "report-user-meta";
      meta.textContent =
        "@" + member.username + " · UID " + (member.uid || "—") +
        (member.isBanned ? " · 已封禁" : "");
      main.append(name, meta);

      const role = document.createElement("span");
      role.className = "report-user-role";
      role.textContent = member.role || "游客";

      button.append(avatar, main, role);
      item.appendChild(button);
      fragment.appendChild(item);
    });
    el.adminBanSearchResults.replaceChildren(fragment);
    el.adminBanSearchResults.hidden = false;
    el.adminBanSearch.setAttribute("aria-expanded", "true");
  }

  function selectBanMember(member) {
    state.banSelectedMember = member;
    el.adminBanIdentifier.value = member.id || "";
    el.adminBanSearch.value = banMemberLabel(member);
    el.adminBanSelected.textContent =
      "已选择：" + banMemberLabel(member) + " · " + (member.role || "游客") +
      (member.isBanned ? " · 已封禁" : "");
    el.adminBanSelectedRow.hidden = false;
    hideBanSearchResults();
    clearBanSearchError();
    setAdminStatus(el.adminBanStatus, "", "");
  }

  function searchBanMembers(query) {
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.adminSearch !== "function") {
      setBanSearchError("成员搜索功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const seq = ++state.banSearchSeq;
    showBanSearchMessage("正在搜索…");
    Promise.resolve(AuthAPI.adminSearch(query))
      .then(function (accounts) {
        if (seq !== state.banSearchSeq) return;
        state.banSearchResults = Array.isArray(accounts) ? accounts : [];
        renderBanSearchResults(state.banSearchResults);
      })
      .catch(function (error) {
        if (seq !== state.banSearchSeq) return;
        state.banSearchResults = [];
        hideBanSearchResults();
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=index.html");
          return;
        }
        const message = error && error.message ? error.message : "搜索成员失败，请稍后重试。";
        setBanSearchError(message);
      });
  }

  function handleBanSearchInput() {
    if (!el.adminBanSearch) return;
    clearBanSearchError();
    window.clearTimeout(state.banSearchTimer);
    state.banSearchSeq += 1;
    if (state.banSelectedMember) {
      state.banSelectedMember = null;
      el.adminBanIdentifier.value = "";
      el.adminBanSelectedRow.hidden = true;
      el.adminBanSelected.textContent = "";
    }
    const query = el.adminBanSearch.value.trim();
    if (!query) {
      state.banSearchResults = [];
      hideBanSearchResults();
      return;
    }
    showBanSearchMessage("正在搜索…");
    state.banSearchTimer = window.setTimeout(function () {
      searchBanMembers(query);
    }, 220);
  }

  function handleBanSearchResultClick(event) {
    const button = event.target.closest("[data-ban-member-id]");
    if (!button) return;
    const member = state.banSearchResults.find(function (item) {
      return item.id === button.getAttribute("data-ban-member-id");
    });
    if (member) selectBanMember(member);
  }

  function handleBanSearchKeydown(event) {
    const first = el.adminBanSearchResults.querySelector("[data-ban-member-id]");
    if (event.key === "Escape") {
      hideBanSearchResults();
      return;
    }
    if (event.key === "ArrowDown" && first) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.key === "Enter" && first && !el.adminBanSearchResults.hidden) {
      event.preventDefault();
      first.click();
    }
  }

  function handleBanSearchClear() {
    resetBanSearch();
    el.adminBanSearch.focus();
  }

  function handleAdminBan(event) {
    event.preventDefault();
    const action =
      event.submitter && event.submitter.getAttribute("data-ban-action") === "unban"
        ? "unban"
        : "ban";
    const identifier = el.adminBanIdentifier.value.trim();
    if (!identifier || !state.banSelectedMember) {
      setAdminStatus(el.adminBanStatus, "请从搜索结果中选择要操作的成员。", "error");
      setBanSearchError("请从搜索结果中选择要操作的成员。");
      el.adminBanSearch.focus();
      return;
    }
    if (state.account && identifier === String(state.account.id || "")) {
      setAdminStatus(el.adminBanStatus, "不能封禁或解封当前登录的管理员账号。", "error");
      return;
    }
    const myLevel = Number(state.account && state.account.roleLevel);
    const targetLevel = Number(state.banSelectedMember.roleLevel);
    if (Number.isFinite(myLevel) && Number.isFinite(targetLevel) && targetLevel >= myLevel) {
      setAdminStatus(el.adminBanStatus, "只能封禁或解封权限低于自己的账号。", "error");
      return;
    }
    const rawDuration = el.adminBanDuration.value.trim();
    const unit = el.adminBanUnit.value === "days" ? "days" : "hours";
    let duration = null;
    if (action === "ban" && !rawDuration) {
      setAdminStatus(el.adminBanStatus, "请输入封禁时长。", "error");
      el.adminBanDuration.focus();
      return;
    }
    if (action === "ban") {
      const value = Number(rawDuration);
      if (!Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
        setAdminStatus(el.adminBanStatus, "封禁时长必须是大于 0 的整数。", "error");
        return;
      }
      const totalHours = unit === "days" ? value * 24 : value;
      if (totalHours > 365 * 24) {
        setAdminStatus(el.adminBanStatus, "封禁时长不能超过 365 天。", "error");
        return;
      }
      duration = value;
    }
    setAdminStatus(el.adminBanStatus, action === "unban" ? "正在解封…" : "正在封禁…", "");
    el.adminBanResult.textContent = "";
    setFormBusy(el.adminBanForm, true);
    Promise.resolve(AuthAPI.adminBan(identifier, action === "unban" ? null : duration, unit))
      .then(function (account) {
        setAdminStatus(
          el.adminBanStatus,
          account.isBanned
            ? "已封禁 " + displayLabel(account) + "，解封时间 " + formatDateTime(account.bannedUntil) + "。"
            : "已解封 " + displayLabel(account) + "。",
          "success"
        );
        el.adminBanResult.appendChild(createAdminResult(account));
        showToast(account.isBanned ? "账号已封禁。" : "账号已解封。", "success");
      })
      .catch(function (error) {
        setAdminStatus(
          el.adminBanStatus,
          error && error.message ? error.message : "操作失败，请稍后重试。",
          "error"
        );
      })
      .then(function () {
        setFormBusy(el.adminBanForm, false);
      });
  }

  function handleRedeemCdk(event) {
    event.preventDefault();
    if (state.cdkBusy) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.redeemCdk !== "function") {
      setAdminStatus(el.redeemStatus, "CDK 功能还没有加载好，请刷新页面后再试。", "error");
      return;
    }
    const code = el.redeemCodeInput.value.trim();
    if (!code) {
      setAdminStatus(el.redeemStatus, "请输入 CDK。", "error");
      el.redeemCodeInput.focus();
      return;
    }
    state.cdkBusy = true;
    setFormBusy(el.redeemForm, true);
    if (el.redeemSubmit) el.redeemSubmit.textContent = "正在核验…";
    setAdminStatus(el.redeemStatus, "正在核验 CDK…", "");
    Promise.resolve(AuthAPI.redeemCdk(code))
      .then(function (user) {
        markServiceOnline();
        state.cdkBusy = false;
        setFormBusy(el.redeemForm, false);
        if (el.redeemSubmit) el.redeemSubmit.textContent = "转正";
        showToast("转正成功，你已成为成员。", "success");
        if (user) applyAccount(user);
      })
      .catch(function (error) {
        state.cdkBusy = false;
        setFormBusy(el.redeemForm, false);
        if (el.redeemSubmit) el.redeemSubmit.textContent = "转正";
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=index.html");
          return;
        }
        const message = error && error.message ? error.message : "CDK 兑换失败，请稍后重试。";
        if (message && message.indexOf("服务") !== -1) markServiceIssue(message);
        setAdminStatus(el.redeemStatus, message, "error");
      });
  }

  function handleCreateCdk() {
    if (state.cdkBusy) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.createCdk !== "function") {
      setAdminStatus(el.cdkCreateStatus, "CDK 功能还没有加载好，请刷新页面后再试。", "error");
      return;
    }
    state.cdkBusy = true;
    el.createCdkButton.disabled = true;
    el.createCdkButton.textContent = "正在生成…";
    setAdminStatus(el.cdkCreateStatus, "正在生成 CDK…", "");
    Promise.resolve(AuthAPI.createCdk())
      .then(function (code) {
        markServiceOnline();
        state.cdkBusy = false;
        el.createCdkButton.disabled = false;
        el.createCdkButton.textContent = "新建 CDK";
        el.cdkCodeText.textContent = code || "";
        el.cdkCreateResult.hidden = !code;
        setAdminStatus(el.cdkCreateStatus, "新的 CDK 已生成，请复制保存。", "success");
        showToast("CDK 已生成。", "success");
      })
      .catch(function (error) {
        state.cdkBusy = false;
        el.createCdkButton.disabled = false;
        el.createCdkButton.textContent = "新建 CDK";
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=index.html");
          return;
        }
        const message = error && error.message ? error.message : "CDK 生成失败，请稍后重试。";
        setAdminStatus(el.cdkCreateStatus, message, "error");
      });
  }

  function handleCopyCdk() {
    const code = el.cdkCodeText ? el.cdkCodeText.textContent.trim() : "";
    if (!code) return;
    copyText(code)
      .then(function () {
        showToast("CDK 已复制。", "success");
      })
      .catch(function () {
        showToast("复制失败，请手动选择 CDK。", "error");
      });
  }

  function hideMemberSearchResults() {
    if (!el.memberSearchResults || !el.memberSearchInput) return;
    el.memberSearchResults.hidden = true;
    el.memberSearchResults.replaceChildren();
    el.memberSearchInput.setAttribute("aria-expanded", "false");
  }

  function showMemberSearchMessage(message) {
    if (!el.memberSearchResults || !el.memberSearchInput) return;
    const item = document.createElement("li");
    item.className = "report-user-empty";
    item.textContent = message;
    el.memberSearchResults.replaceChildren(item);
    el.memberSearchResults.hidden = false;
    el.memberSearchInput.setAttribute("aria-expanded", "true");
  }

  function renderMemberSearchResults(members) {
    if (!el.memberSearchResults) return;
    if (!members.length) {
      showMemberSearchMessage("没有找到匹配的成员。");
      return;
    }
    const fragment = document.createDocumentFragment();
    members.forEach(function (member) {
      const item = document.createElement("li");
      item.setAttribute("role", "option");
      const button = document.createElement("button");
      button.type = "button";
      button.className = "report-user-option";
      button.setAttribute("data-member-uid", member.uid || "");

      const avatar = document.createElement("span");
      avatar.className = "report-user-avatar";
      avatar.setAttribute("aria-hidden", "true");
      applyAvatarVisual(
        avatar,
        member.displayName || member.username || "M",
        member.avatarUrl
      );

      const main = document.createElement("span");
      main.className = "report-user-main";
      const name = document.createElement("span");
      name.className = "report-user-name";
      name.textContent = member.displayName || member.username || "成员";
      const meta = document.createElement("span");
      meta.className = "report-user-meta";
      meta.textContent =
        "@" + member.username + " · UID " + (member.uid || "—");
      main.append(name, meta);

      const role = document.createElement("span");
      role.className = "report-user-role";
      role.textContent = member.role || "游客";

      button.append(avatar, main, role);
      item.appendChild(button);
      fragment.appendChild(item);
    });
    el.memberSearchResults.replaceChildren(fragment);
    el.memberSearchResults.hidden = false;
    el.memberSearchInput.setAttribute("aria-expanded", "true");
  }

  function runMemberSearch(query) {
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.searchMembers !== "function") {
      showMemberSearchMessage("成员搜索功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const seq = ++state.memberSearchSeq;
    Promise.resolve(AuthAPI.searchMembers(query))
      .then(function (members) {
        if (seq !== state.memberSearchSeq) return;
        state.memberSearchResults = Array.isArray(members) ? members : [];
        renderMemberSearchResults(state.memberSearchResults);
      })
      .catch(function (error) {
        if (seq !== state.memberSearchSeq) return;
        state.memberSearchResults = [];
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=index.html");
          return;
        }
        const message = error && error.message ? error.message : "搜索成员失败，请稍后重试。";
        showMemberSearchMessage(message);
      });
  }

  function handleMemberSearchInput() {
    if (!el.memberSearchInput) return;
    const query = el.memberSearchInput.value.trim();
    window.clearTimeout(state.memberSearchTimer);
    state.memberSearchSeq += 1;
    if (!query) {
      state.memberSearchResults = [];
      hideMemberSearchResults();
      return;
    }
    showMemberSearchMessage("正在搜索…");
    state.memberSearchTimer = window.setTimeout(function () {
      runMemberSearch(query);
    }, 220);
  }

  function handleMemberSearchClick(event) {
    const button = event.target.closest("[data-member-uid]");
    if (!button) return;
    const uid = button.getAttribute("data-member-uid");
    if (!uid) return;
    const target = "/" + encodeURIComponent(uid);
    if (window.MilkSecSPA && typeof window.MilkSecSPA.navigate === "function") {
      window.MilkSecSPA.navigate(target);
    } else {
      window.location.assign(target);
    }
  }

  function handleMemberSearchKeydown(event) {
    const first = el.memberSearchResults.querySelector("[data-member-uid]");
    if (event.key === "Escape") {
      hideMemberSearchResults();
      return;
    }
    if (event.key === "ArrowDown" && first) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.key === "Enter" && first && !el.memberSearchResults.hidden) {
      event.preventDefault();
      first.click();
    }
  }

  function bindEvents() {
    el.consoleRetry.addEventListener("click", checkSession);
    el.navLogout.addEventListener("click", handleLogout);
    el.logoutButton.addEventListener("click", handleLogout);
    el.copyIdButton.addEventListener("click", handleCopyId);
    if (el.adminSearchForm) el.adminSearchForm.addEventListener("submit", handleAdminSearch);
    if (el.adminRegisterForm) el.adminRegisterForm.addEventListener("submit", handleAdminRegister);
    if (el.adminBanForm) el.adminBanForm.addEventListener("submit", handleAdminBan);
    if (el.adminBanSearch && el.adminBanSearchResults) {
      el.adminBanSearch.addEventListener("input", handleBanSearchInput);
      el.adminBanSearch.addEventListener("keydown", handleBanSearchKeydown);
      el.adminBanSearchResults.addEventListener("click", handleBanSearchResultClick);
      if (el.adminBanSearchClear) {
        el.adminBanSearchClear.addEventListener("click", handleBanSearchClear);
      }
      el.adminBanSearchResults.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          hideBanSearchResults();
          el.adminBanSearch.focus();
        }
      });
      if (el.adminBanField) {
        document.addEventListener("click", function (event) {
          if (!el.adminBanField.contains(event.target)) hideBanSearchResults();
        });
      }
    }
    if (el.redeemForm) el.redeemForm.addEventListener("submit", handleRedeemCdk);
    if (el.createCdkButton) el.createCdkButton.addEventListener("click", handleCreateCdk);
    if (el.copyCdkButton) el.copyCdkButton.addEventListener("click", handleCopyCdk);
    window.addEventListener("milksec:profile-updated", function (event) {
      const updated = event.detail;
      if (!updated || !state.account || String(updated.id) !== String(state.account.id)) {
        return;
      }
      applyAccount(Object.assign({}, state.account, updated));
    });
    if (el.memberSearch && el.memberSearchInput && el.memberSearchResults) {
      el.memberSearchInput.addEventListener("input", handleMemberSearchInput);
      el.memberSearchInput.addEventListener("keydown", handleMemberSearchKeydown);
      el.memberSearchResults.addEventListener("click", handleMemberSearchClick);
      el.memberSearchResults.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          hideMemberSearchResults();
          el.memberSearchInput.focus();
        }
      });
      document.addEventListener("click", function (event) {
        if (!el.memberSearch.contains(event.target)) hideMemberSearchResults();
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
    bindEvents();
    el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    checkSession();
  }

  init();
})();
