(function () {
  "use strict";

  const el = {
    loading: document.getElementById("memberLoading"),
    error: document.getElementById("memberError"),
    errorText: document.getElementById("memberErrorText"),
    content: document.getElementById("memberContent"),
    avatar: document.getElementById("memberAvatar"),
    name: document.getElementById("memberName"),
    username: document.getElementById("memberUsername"),
    uid: document.getElementById("memberUid"),
    uidBar: document.getElementById("memberUidBar"),
    role: document.getElementById("memberRole"),
    bio: document.getElementById("memberBio"),
    created: document.getElementById("memberCreated"),
    editButton: document.getElementById("memberEditButton"),
  };

  const state = {
    account: window.MILKSEC_SITE_ACCOUNT || null,
    member: null,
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

  function getUidFromPath() {
    const raw = window.location.pathname.replace(/^\/+|\/+$/g, "");
    return /^[1-9][0-9]{0,18}$/.test(raw) ? raw : "";
  }

  function applyAvatarVisual(host, label, avatarUrl) {
    if (!host) return;
    if (avatarUrl) {
      host.classList.add("has-image");
      host.style.backgroundImage =
        'url("' + String(avatarUrl).replace(/["\\\n\r]/g, encodeURIComponent) + '")';
      host.textContent = "";
    } else {
      host.classList.remove("has-image");
      host.style.backgroundImage = "";
      host.textContent = Array.from(label || "M")[0].toUpperCase();
    }
  }

  function updateEditButton() {
    const own =
      state.account &&
      state.member &&
      String(state.account.uid || "") === String(state.member.uid || "");
    el.editButton.hidden = !own;
  }

  function renderMember(member) {
    state.member = member;
    const label = member.displayName || member.username;
    el.name.textContent = label;
    el.username.textContent = member.username || "—";
    el.uid.textContent = member.uid || "—";
    el.uidBar.textContent = member.uid || "—";
    el.role.textContent = member.role || "游客";
    el.bio.textContent = member.bio || "这个人还没有填写个人简介。";
    el.created.textContent = formatDateTime(member.createdAt);
    applyAvatarVisual(el.avatar, label, member.avatarUrl);
    updateEditButton();
    document.title = "成员主页 // " + label + " · MilkSec";
    el.loading.hidden = true;
    el.error.hidden = true;
    el.content.hidden = false;
  }

  function showError(message) {
    el.loading.hidden = true;
    el.content.hidden = true;
    el.error.hidden = false;
    el.errorText.textContent = message || "没有找到这个成员主页。";
  }

  function loadMember() {
    const uid = getUidFromPath();
    if (!uid) {
      showError("URL 里没有有效的成员 UID。");
      return;
    }
    if (typeof AuthAPI === "undefined" || typeof AuthAPI.getMember !== "function") {
      showError("成员主页功能还没有加载好，请刷新页面后再试。");
      return;
    }
    el.loading.hidden = false;
    el.error.hidden = true;
    el.content.hidden = true;
    AuthAPI.getMember(uid)
      .then(function (member) {
        if (!member) {
          showError("没有找到这个成员主页。");
          return;
        }
        renderMember(member);
      })
      .catch(function (error) {
        showError(error && error.message ? error.message : "没有找到这个成员主页。");
      });
  }

  function bindEvents() {
    window.addEventListener("milksec:account-ready", function (event) {
      state.account = event.detail || null;
      updateEditButton();
    });
    window.addEventListener("milksec:profile-updated", function (event) {
      const account = event.detail;
      if (!account || !state.member) return;
      if (String(account.uid || "") !== String(state.member.uid || "")) return;
      state.member = Object.assign({}, state.member, {
        displayName: account.displayName,
        avatarUrl: account.avatarUrl,
        bio: account.bio,
        role: account.role,
      });
      renderMember(state.member);
    });
    el.editButton.addEventListener("click", function () {
      if (state.account && window.ProfileUI) {
        window.ProfileUI.open(state.account);
      }
    });
  }

  function init() {
    bindEvents();
    loadMember();
  }

  init();
})();
