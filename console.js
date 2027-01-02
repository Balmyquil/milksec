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
    consolePreviewView: document.getElementById("consolePreviewView"),
    consoleApiView: document.getElementById("consoleApiView"),
    consoleNavPreview: document.getElementById("consoleNavPreview"),
    consoleNavApi: document.getElementById("consoleNavApi"),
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
    adminBanIdentifier: document.getElementById("adminBanIdentifier"),
    adminBanUntil: document.getElementById("adminBanUntil"),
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
    apiKeyStatus: document.getElementById("apiKeyStatus"),
    apiKeyLocked: document.getElementById("apiKeyLocked"),
    apiKeyGroups: document.getElementById("apiKeyGroups"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: null,
    checking: false,
    loggingOut: false,
    cdkBusy: false,
    view: "preview",
    apiLoading: false,
    apiBusy: false,
    apiGroups: [],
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
    const profileHref = account.uid ? "/" + encodeURIComponent(account.uid) : "app.html";
    el.consoleName.textContent = label;
    if (el.consoleIdentityName) el.consoleIdentityName.textContent = label;
    applyAvatarVisual(el.avatarEditButton, label, account.avatarUrl);
    el.avatarEditButton.setAttribute("href", profileHref);
    el.avatarEditButton.title = "查看我的主页";
    el.avatarEditButton.setAttribute("aria-label", "查看我的主页");
    if (el.navUserChip) {
      el.navUserChip.setAttribute("href", profileHref);
      el.navUserChip.title = "查看我的主页：" + label;
    }
    el.factRole.textContent = account.role || "游客";
    el.factUsername.textContent = account.username;
    el.factId.textContent = account.id ? "#" + account.id.slice(0, 8) + "…" : "—";
    el.factId.title = account.id || "";
    el.factCreated.textContent = formatDateTime(account.createdAt);
    el.factLogin.textContent = formatDateTime(account.lastLoginAt || new Date().toISOString());
    document.title = "主界面 // " + label + " · MilkSec";
    setHeader(account);
    if (state.view === "api") loadApiKeys();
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

  function setAdminStatus(node, message, tone) {
    if (!node) return;
    node.textContent = message || "";
    node.hidden = !message;
    node.classList.toggle("is-error", tone === "error");
    node.classList.toggle("is-success", tone === "success");
  }

  function setFormBusy(form, busy) {
    if (!form) return;
    Array.from(form.querySelectorAll("input, button")).forEach(function (node) {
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

  function handleAdminBan(event) {
    event.preventDefault();
    const identifier = el.adminBanIdentifier.value.trim();
    if (!identifier) {
      setAdminStatus(el.adminBanStatus, "请填写用户名、UID 或 UUID。", "error");
      return;
    }
    let bannedUntil = null;
    const rawUntil = el.adminBanUntil.value;
    if (rawUntil) {
      const date = new Date(rawUntil);
      if (Number.isNaN(date.getTime())) {
        setAdminStatus(el.adminBanStatus, "解封时间格式不正确。", "error");
        return;
      }
      if (date.getTime() <= Date.now()) {
        setAdminStatus(el.adminBanStatus, "解封时间必须晚于当前时间。", "error");
        return;
      }
      bannedUntil = date.toISOString();
    }
    setAdminStatus(el.adminBanStatus, "正在更新封禁状态…", "");
    el.adminBanResult.textContent = "";
    setFormBusy(el.adminBanForm, true);
    Promise.resolve(AuthAPI.adminBan(identifier, bannedUntil))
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
          window.location.replace("login.html?next=app.html");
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
          window.location.replace("login.html?next=app.html");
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

  function setConsoleView(view) {
    const next = view === "api" ? "api" : "preview";
    state.view = next;
    if (el.consolePreviewView) el.consolePreviewView.hidden = next !== "preview";
    if (el.consoleApiView) el.consoleApiView.hidden = next !== "api";
    [
      [el.consoleNavPreview, "preview"],
      [el.consoleNavApi, "api"],
    ].forEach(function (pair) {
      const button = pair[0];
      if (!button) return;
      const active = pair[1] === next;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (next === "api") loadApiKeys();
  }

  function setApiBusy(busy) {
    state.apiBusy = Boolean(busy);
    if (!el.apiKeyGroups) return;
    el.apiKeyGroups.querySelectorAll("button").forEach(function (node) {
      node.disabled = state.apiBusy;
    });
  }

  function createApiKeyGroup(group) {
    const section = document.createElement("article");
    section.className = "api-key-group";

    const head = document.createElement("div");
    head.className = "api-key-group-head";
    const info = document.createElement("div");
    info.className = "api-key-group-info";
    const name = document.createElement("strong");
    const type = String(group.type || "").toLowerCase();
    const typeName = type === "ds1" ? "DeepSeek 密钥" : type === "s1" ? "OpenAI 密钥" : String(group.type || "").toUpperCase();
    name.textContent = typeName + " · " + (group.label || type.toUpperCase());
    const quota = document.createElement("span");
    quota.className = "api-key-quota";
    const keys = Array.isArray(group.keys) ? group.keys : [];
    quota.textContent = "已获取 " + keys.length + " / " + group.limit;
    info.append(name, quota);
    const badge = document.createElement("span");
    badge.className = "api-key-badge" + (keys.length ? " is-claimed" : "");
    badge.textContent = keys.length ? "已申请" : "未申请";
    head.append(info, badge);
    section.appendChild(head);

    if (keys.length) {
      const list = document.createElement("div");
      list.className = "api-key-list";
      keys.forEach(function (item) {
        const row = document.createElement("div");
        row.className = "api-key-row";
        const code = document.createElement("code");
        code.className = "api-key-value";
        code.textContent = item.key || "—";
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "btn btn-outline api-key-copy";
        copy.setAttribute("data-copy-api-key", item.key || "");
        copy.textContent = "复制";
        row.append(code, copy);
        list.appendChild(row);
      });
      section.appendChild(list);
    } else {
      const empty = document.createElement("p");
      empty.className = "api-key-empty";
      empty.textContent = "尚未申请。点击对应“申请”按钮后才会在这里显示密钥。";
      section.appendChild(empty);
    }

    const remaining = Number(group.limit) - keys.length;
    if (remaining > 0) {
      const actions = document.createElement("div");
      actions.className = "api-key-actions";
      const claim = document.createElement("button");
      claim.type = "button";
      claim.className = "btn btn-primary api-key-claim";
      claim.setAttribute("data-api-claim", group.type || "");
      claim.textContent = type === "ds1"
        ? "申请DeepSeek秘钥"
        : type === "s1"
          ? "申请OpenAI秘钥（自备魔法上网）"
          : (keys.length ? "申请剩余 " + remaining + " 个" : "申请");
      actions.appendChild(claim);
      section.appendChild(actions);
    }
    return section;
  }

  function renderApiKeyGroups(groups) {
    const list = Array.isArray(groups) ? groups : [];
    state.apiGroups = list;
    if (!el.apiKeyGroups) return;
    el.apiKeyGroups.replaceChildren();
    const visible = list.filter(function (group) {
      return Number(group.limit) > 0;
    });
    const locked = !state.account || Number(state.account.roleLevel) < 1 || !visible.length;
    if (el.apiKeyLocked) el.apiKeyLocked.hidden = !locked;
    if (locked) return;
    visible.forEach(function (group) {
      el.apiKeyGroups.appendChild(createApiKeyGroup(group));
    });
  }

  function loadApiKeys() {
    if (!state.account || state.apiLoading) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getApiKeys !== "function") {
      setAdminStatus(el.apiKeyStatus, "API Key 功能还没有加载好，请刷新页面后再试。", "error");
      return;
    }
    state.apiLoading = true;
    setAdminStatus(el.apiKeyStatus, "正在读取 API Key…", "");
    if (el.apiKeyGroups) el.apiKeyGroups.replaceChildren();
    Promise.resolve(AuthAPI.getApiKeys())
      .then(function (groups) {
        state.apiLoading = false;
        markServiceOnline();
        setAdminStatus(el.apiKeyStatus, "", "");
        renderApiKeyGroups(groups);
      })
      .catch(function (error) {
        state.apiLoading = false;
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=app.html");
          return;
        }
        const message = error && error.message ? error.message : "读取 API Key 失败，请稍后重试。";
        if (el.apiKeyGroups) el.apiKeyGroups.replaceChildren();
        setAdminStatus(el.apiKeyStatus, message, "error");
      });
  }

  function handleApiKeyClick(event) {
    const copyButton = event.target.closest("[data-copy-api-key]");
    if (copyButton) {
      const key = copyButton.getAttribute("data-copy-api-key");
      if (!key) return;
      copyText(key)
        .then(function () {
          showToast("API Key 已复制。", "success");
        })
        .catch(function () {
          showToast("复制失败，请手动选择 API Key。", "error");
        });
      return;
    }

    const claimButton = event.target.closest("[data-api-claim]");
    if (!claimButton || state.apiBusy) return;
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.claimApiKeys !== "function") {
      setAdminStatus(el.apiKeyStatus, "API Key 功能还没有加载好，请刷新页面后再试。", "error");
      return;
    }
    const type = claimButton.getAttribute("data-api-claim");
    state.apiBusy = true;
    setApiBusy(true);
    setAdminStatus(el.apiKeyStatus, "正在申请 API Key…", "");
    Promise.resolve(AuthAPI.claimApiKeys(type))
      .then(function (groups) {
        markServiceOnline();
        state.apiBusy = false;
        renderApiKeyGroups(groups);
        setApiBusy(false);
        setAdminStatus(el.apiKeyStatus, "", "");
        showToast("API Key 已获取。", "success");
      })
      .catch(function (error) {
        state.apiBusy = false;
        setApiBusy(false);
        if (error && error.code === "UNAUTHENTICATED") {
          window.location.replace("login.html?next=app.html");
          return;
        }
        const message = error && error.message ? error.message : "API Key 申请失败，请稍后重试。";
        setAdminStatus(el.apiKeyStatus, message, "error");
      });
  }

  function bindEvents() {
    el.consoleRetry.addEventListener("click", checkSession);
    el.navLogout.addEventListener("click", handleLogout);
    el.logoutButton.addEventListener("click", handleLogout);
    el.copyIdButton.addEventListener("click", handleCopyId);
    if (el.adminSearchForm) el.adminSearchForm.addEventListener("submit", handleAdminSearch);
    if (el.adminRegisterForm) el.adminRegisterForm.addEventListener("submit", handleAdminRegister);
    if (el.adminBanForm) el.adminBanForm.addEventListener("submit", handleAdminBan);
    if (el.redeemForm) el.redeemForm.addEventListener("submit", handleRedeemCdk);
    if (el.createCdkButton) el.createCdkButton.addEventListener("click", handleCreateCdk);
    if (el.copyCdkButton) el.copyCdkButton.addEventListener("click", handleCopyCdk);
    if (el.consoleNavPreview) {
      el.consoleNavPreview.addEventListener("click", function () {
        setConsoleView("preview");
      });
    }
    if (el.consoleNavApi) {
      el.consoleNavApi.addEventListener("click", function () {
        setConsoleView("api");
      });
    }
    if (el.apiKeyGroups) el.apiKeyGroups.addEventListener("click", handleApiKeyClick);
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
