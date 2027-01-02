(function () {
  "use strict";

  const USERNAME_MIN = 3;
  const USERNAME_MAX = 24;
  const DISPLAY_NAME_MAX = 24;
  const PASSWORD_MIN = 6;
  const PASSWORD_MAX = 64;
  const INTERNAL_NEXT = ["index.html", "report.html", "introduce.html"];
  const FINOS_RETURN_ORIGINS = [
    "https://finos.milksec.top",
    "https://finos.t03123043372.workers.dev",
  ];

  function resolveReturnTarget(rawNext) {
    if (INTERNAL_NEXT.includes(rawNext)) {
      return { kind: "internal", href: rawNext };
    }
    if (!rawNext) return { kind: "internal", href: "index.html" };

    let parsed;
    try {
      parsed = new URL(rawNext);
    } catch (_) {
      return { kind: "internal", href: "index.html" };
    }
    if (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      FINOS_RETURN_ORIGINS.includes(parsed.origin) &&
      (parsed.pathname === "/" || parsed.pathname === "/index.html")
    ) {
      return { kind: "finos", href: parsed.origin + "/index.html" };
    }
    return { kind: "internal", href: "index.html" };
  }

  const MODE_COPY = {
    login: {
      formTitle: "成员登录",
      formSubtitle: "输入成员代号与口令，接入成员终端。",
      submit: "验证并接入",
      switchPrompt: "还没有账号？",
      switchLabel: "立即注册",
      passwordHint: "至少 6 位",
    },
    register: {
      formTitle: "登记成员代号",
      formSubtitle: "选一个成员代号，设置口令，然后接入终端。",
      submit: "创建代号并接入",
      switchPrompt: "已经有账号了？",
      switchLabel: "直接登录",
      passwordHint: "6–64 位",
    },
  };

  const params = new URLSearchParams(window.location.search);
  const returnTarget = resolveReturnTarget(params.get("next"));

  function destinationFor(account) {
    if (returnTarget.kind !== "finos") return returnTarget.href;
    const uid = account && account.uid != null ? String(account.uid).trim() : "";
    if (!/^[1-9][0-9]{0,18}$/.test(uid)) return returnTarget.href;
    const url = new URL(returnTarget.href);
    url.searchParams.set("milksec_uid", uid);
    return url.toString();
  }

  const el = {
    topbar: document.getElementById("topbar"),
    serviceBanner: document.getElementById("serviceBanner"),
    serviceBannerText: document.getElementById("serviceBannerText"),
    loginEyebrowText: document.getElementById("loginEyebrowText"),
    authTabs: document.getElementById("authTabs"),
    tabs: Array.from(document.querySelectorAll(".auth-tab")),
    formTitle: document.getElementById("formTitle"),
    formSubtitle: document.getElementById("formSubtitle"),
    formStep: document.getElementById("formStep"),
    form: document.getElementById("authForm"),
    usernameField: document.getElementById("usernameField"),
    username: document.getElementById("username"),
    usernameError: document.getElementById("usernameError"),
    displayNameField: document.getElementById("displayNameField"),
    displayName: document.getElementById("displayName"),
    displayNameError: document.getElementById("displayNameError"),
    passwordField: document.getElementById("passwordField"),
    password: document.getElementById("password"),
    passwordError: document.getElementById("passwordError"),
    passwordHint: document.getElementById("passwordHint"),
    passwordToggle: document.getElementById("passwordToggle"),
    confirmField: document.getElementById("confirmField"),
    confirmPassword: document.getElementById("confirmPassword"),
    confirmPasswordError: document.getElementById("confirmPasswordError"),
    formAlert: document.getElementById("formAlert"),
    formAlertText: document.getElementById("formAlertText"),
    submitButton: document.getElementById("submitButton"),
    submitLabel: document.getElementById("submitLabel"),
    switchPrompt: document.getElementById("switchPrompt"),
    switchButton: document.getElementById("switchButton"),
  };

  const fields = {
    username: { input: el.username, error: el.usernameError, wrap: el.usernameField },
    displayName: { input: el.displayName, error: el.displayNameError, wrap: el.displayNameField },
    password: { input: el.password, error: el.passwordError, wrap: el.passwordField },
    confirmPassword: { input: el.confirmPassword, error: el.confirmPasswordError, wrap: el.confirmField },
  };

  const state = {
    mode: "login",
    loading: false,
    offline: false,
  };

  function charLength(value) {
    return Array.from(value).length;
  }

  function clearFieldError(name) {
    const field = fields[name];
    if (!field) return;
    field.wrap.classList.remove("has-error");
    field.error.textContent = "";
    field.input.removeAttribute("aria-invalid");
  }

  function clearFieldErrors() {
    Object.keys(fields).forEach(clearFieldError);
  }

  function setFieldError(name, message) {
    const field = fields[name];
    if (!field) return;
    field.wrap.classList.add("has-error");
    field.error.textContent = message;
    field.input.setAttribute("aria-invalid", "true");
  }

  function clearFormAlert() {
    el.formAlert.hidden = true;
    el.formAlertText.textContent = "";
  }

  function showFormAlert(message) {
    el.formAlertText.textContent = message;
    el.formAlert.hidden = false;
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

  function isConnectionError(error) {
    if (!error) return false;
    if (error.status >= 500) return true;
    return error.code === "NETWORK" || error.code === "SERVICE_UNAVAILABLE" || error.code === "INTERNAL";
  }

  function updateStatusTexts(isOffline) {
    if (el.loginEyebrowText) {
      el.loginEyebrowText.textContent = isOffline
        ? "SYSTEM OFFLINE · 终端未连接"
        : "ACCESS_CHANNEL · 成员认证";
    }
    document.querySelectorAll(".term-state").forEach(function (node) {
      node.textContent = isOffline ? "OFFLINE" : "ONLINE";
    });
  }

  function setOfflineMode(message) {
    state.offline = true;
    document.body.classList.add("is-offline");
    updateStatusTexts(true);
    setLoading(state.loading);
    markServiceIssue(message || "服务离线，终端未连接。");
  }

  function setOnlineMode() {
    state.offline = false;
    document.body.classList.remove("is-offline");
    updateStatusTexts(false);
    setLoading(state.loading);
    markServiceOnline();
  }

  function resetPasswordVisibility() {
    el.password.type = "password";
    el.passwordToggle.setAttribute("aria-pressed", "false");
    el.passwordToggle.setAttribute("aria-label", "显示密码");
  }

  function clearSecrets() {
    el.displayName.value = "";
    el.password.value = "";
    el.confirmPassword.value = "";
    resetPasswordVisibility();
  }

  function updateSubmitLabel() {
    if (state.offline) {
      el.submitLabel.textContent = "终端未连接";
    } else if (state.loading) {
      el.submitLabel.textContent = state.mode === "register" ? "正在创建账号…" : "正在登录…";
    } else {
      el.submitLabel.textContent = MODE_COPY[state.mode].submit;
    }
  }

  function renderMode(mode, options) {
    const settings = options || {};
    state.mode = mode === "register" ? "register" : "login";
    const copy = MODE_COPY[state.mode];

    el.authTabs.dataset.mode = state.mode;
    el.tabs.forEach(function (tab) {
      const active = tab.dataset.mode === state.mode;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.tabIndex = active ? 0 : -1;
    });

    el.formTitle.textContent = copy.formTitle;
    el.formSubtitle.textContent = copy.formSubtitle;
    el.formStep.textContent = state.mode === "register" ? "02" : "01";
    el.passwordHint.textContent = copy.passwordHint;
    el.password.autocomplete = state.mode === "register" ? "new-password" : "current-password";
    el.confirmField.hidden = state.mode !== "register";
    el.displayNameField.hidden = state.mode !== "register";
    el.displayName.required = false;
    el.confirmPassword.required = state.mode === "register";
    el.switchPrompt.textContent = copy.switchPrompt;
    el.switchButton.textContent = copy.switchLabel;

    if (settings.resetSecrets !== false) clearSecrets();
    clearFieldErrors();
    clearFormAlert();
    updateSubmitLabel();
  }

  function switchMode(mode, options) {
    if (state.loading || state.offline) return;
    const settings = options || {};
    const nextMode = mode === "register" ? "register" : "login";
    if (nextMode === state.mode) {
      if (settings.focusUsername) el.username.focus();
      return;
    }
    renderMode(nextMode, { resetSecrets: true });
    if (settings.focusUsername) el.username.focus();
  }

  function validateForm() {
    clearFormAlert();
    clearFieldErrors();

    const username = el.username.value.trim();
    const displayName = state.mode === "register" ? el.displayName.value.trim() : "";
    const password = el.password.value;
    const confirmPassword = el.confirmPassword.value;
    let firstInvalid = null;

    if (!username) {
      setFieldError("username", "先填一个账号名吧。");
      firstInvalid = firstInvalid || fields.username.input;
    } else if (charLength(username) < USERNAME_MIN || charLength(username) > USERNAME_MAX) {
      setFieldError("username", "账号长度需要在 3–24 位之间。");
      firstInvalid = firstInvalid || fields.username.input;
    } else if (/\s/u.test(username)) {
      setFieldError("username", "账号里不能有空格，换一个吧。");
      firstInvalid = firstInvalid || fields.username.input;
    }

    if (state.mode === "register" && charLength(displayName) > DISPLAY_NAME_MAX) {
      setFieldError("displayName", "昵称不能超过 24 个字符。");
      firstInvalid = firstInvalid || fields.displayName.input;
    }

    if (!password) {
      setFieldError("password", "密码还没填。");
      firstInvalid = firstInvalid || fields.password.input;
    } else if (
      state.mode === "register" &&
      (charLength(password) < PASSWORD_MIN || charLength(password) > PASSWORD_MAX)
    ) {
      setFieldError("password", "密码长度需要在 6–64 位之间。");
      firstInvalid = firstInvalid || fields.password.input;
    }

    if (state.mode === "register") {
      if (!confirmPassword) {
        setFieldError("confirmPassword", "再输入一次密码。");
        firstInvalid = firstInvalid || fields.confirmPassword.input;
      } else if (confirmPassword !== password) {
        setFieldError("confirmPassword", "两次输入的密码不一样。");
        firstInvalid = firstInvalid || fields.confirmPassword.input;
      }
    }

    return {
      valid: !firstInvalid,
      username: username,
      displayName: displayName,
      password: password,
      firstInvalid: firstInvalid,
    };
  }

  function setLoading(isLoading) {
    state.loading = Boolean(isLoading);
    const disabled = state.loading || state.offline;
    el.submitButton.disabled = disabled;
    el.submitButton.classList.toggle("is-loading", state.loading);
    el.username.disabled = disabled;
    el.displayName.disabled = disabled;
    el.password.disabled = disabled;
    el.confirmPassword.disabled = disabled;
    el.passwordToggle.disabled = disabled;
    el.switchButton.disabled = disabled;
    el.tabs.forEach(function (tab) {
      tab.disabled = disabled;
    });
    updateSubmitLabel();
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (state.loading || state.offline) return;

    const result = validateForm();
    if (!result.valid) {
      if (result.firstInvalid) result.firstInvalid.focus();
      return;
    }

    const modeAtSubmit = state.mode;
    const action = modeAtSubmit === "register"
      ? AuthAPI.register(result.username, result.password, result.displayName)
      : AuthAPI.login(result.username, result.password);

    setLoading(true);
    Promise.resolve(action)
      .then(function (account) {
        window.location.replace(destinationFor(account));
      })
      .catch(function (error) {
        setLoading(false);
        const message = error && error.message ? error.message : "出了点意外，请稍后再试。";
        if (isConnectionError(error)) {
          setOfflineMode("服务离线，终端未连接。");
        } else {
          markServiceOnline();
          showFormAlert(message);
        }
        if (error && error.code === "INVALID_CREDENTIALS") {
          el.password.focus();
          el.password.select();
        }
      });
  }

  function bindEvents() {
    el.form.addEventListener("submit", handleSubmit);

    el.tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        switchMode(tab.dataset.mode, { focusUsername: false });
      });
    });

    el.authTabs.addEventListener("keydown", function (event) {
      if (state.loading) return;
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      let nextMode = state.mode;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        nextMode = state.mode === "login" ? "register" : "login";
      } else if (event.key === "Home") {
        nextMode = "login";
      } else if (event.key === "End") {
        nextMode = "register";
      }
      switchMode(nextMode, { focusUsername: false });
      const activeTab = el.tabs.find(function (tab) {
        return tab.dataset.mode === state.mode;
      });
      if (activeTab) activeTab.focus();
    });

    el.switchButton.addEventListener("click", function () {
      switchMode(state.mode === "login" ? "register" : "login", { focusUsername: true });
    });

    el.passwordToggle.addEventListener("click", function () {
      const shouldShow = el.password.type === "password";
      el.password.type = shouldShow ? "text" : "password";
      el.passwordToggle.setAttribute("aria-pressed", shouldShow ? "true" : "false");
      el.passwordToggle.setAttribute("aria-label", shouldShow ? "隐藏密码" : "显示密码");
    });

    Object.keys(fields).forEach(function (name) {
      fields[name].input.addEventListener("input", function () {
        clearFieldError(name);
        clearFormAlert();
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

  function checkSession() {
    Promise.resolve(AuthAPI.me())
      .then(function (account) {
        setOnlineMode();
        if (account) {
          window.location.replace(destinationFor(account));
          return;
        }
      })
      .catch(function (error) {
        setOfflineMode("服务离线，终端未连接。");
      });
  }

  function init() {
    bindEvents();
    el.topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    const initialMode = params.get("mode") === "register" ? "register" : "login";
    renderMode(initialMode, { resetSecrets: false });
    checkSession();
  }

  init();
})();
