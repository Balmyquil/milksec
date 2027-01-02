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
    deleteAvatar: document.getElementById("memberDeleteAvatar"),
    deleteName: document.getElementById("memberDeleteName"),
    deleteBio: document.getElementById("memberDeleteBio"),
    deleteDialog: document.getElementById("memberDeleteDialog"),
    deleteTitle: document.getElementById("memberDeleteTitle"),
    deleteText: document.getElementById("memberDeleteText"),
    deleteError: document.getElementById("memberDeleteError"),
    deleteCancel: document.getElementById("memberDeleteCancel"),
    deleteConfirm: document.getElementById("memberDeleteConfirm"),
    toast: document.getElementById("toast"),
  };

  const state = {
    account: window.MILKSEC_SITE_ACCOUNT || null,
    member: null,
    pendingField: null,
    clearing: false,
  };

  const DELETE_COPY = {
    avatar: {
      title: "删除头像？",
      text: "删除后，该成员主页将恢复为默认字母头像，原头像文件也会被删除。",
      done: "头像已删除。",
    },
    displayName: {
      title: "删除昵称？",
      text: "删除后，该成员主页的昵称会恢复为账号名。",
      done: "昵称已删除。",
    },
    bio: {
      title: "删除个人简介？",
      text: "删除后，该成员主页将不再显示个人简介。",
      done: "个人简介已删除。",
    },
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

  function updateAdminControls() {
    const own =
      state.account &&
      state.member &&
      String(state.account.uid || "") === String(state.member.uid || "");
    el.editButton.hidden = !own;
    const canDelete = Boolean(
      state.account && state.member && state.account.isAdmin && !own
    );
    el.deleteAvatar.hidden = !canDelete || !state.member.avatarUrl;
    el.deleteName.hidden = !canDelete;
    el.deleteBio.hidden = !canDelete || !state.member.bio;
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
    updateAdminControls();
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

  function openDeleteDialog(field) {
    const copy = DELETE_COPY[field];
    if (!copy || !el.deleteDialog || !state.member) return;
    state.pendingField = field;
    el.deleteTitle.textContent = copy.title;
    el.deleteText.textContent = copy.text;
    el.deleteError.hidden = true;
    el.deleteError.textContent = "";
    el.deleteConfirm.disabled = false;
    el.deleteConfirm.textContent = "确认删除";
    if (typeof el.deleteDialog.showModal === "function") {
      el.deleteDialog.showModal();
    }
  }

  function closeDeleteDialog() {
    if (!el.deleteDialog || !el.deleteDialog.open) return;
    el.deleteDialog.close();
  }

  function handleConfirmDelete() {
    if (state.clearing || !state.pendingField || !state.member) return;
    const field = state.pendingField;
    const copy = DELETE_COPY[field];
    state.clearing = true;
    el.deleteConfirm.disabled = true;
    el.deleteConfirm.textContent = "正在删除…";
    el.deleteError.hidden = true;
    Promise.resolve(AuthAPI.adminClearProfile(state.member.uid, field))
      .then(function (member) {
        closeDeleteDialog();
        showToast(copy.done, "success");
        if (member) renderMember(member);
      })
      .catch(function (error) {
        el.deleteError.textContent =
          error && error.message ? error.message : "删除失败，请稍后重试。";
        el.deleteError.hidden = false;
      })
      .then(function () {
        state.clearing = false;
        if (el.deleteConfirm) {
          el.deleteConfirm.disabled = false;
          el.deleteConfirm.textContent = "确认删除";
        }
      });
  }

  function bindEvents() {
    window.addEventListener("milksec:account-ready", function (event) {
      state.account = event.detail || null;
      updateAdminControls();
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
    [el.deleteAvatar, el.deleteName, el.deleteBio].forEach(function (button) {
      if (!button) return;
      button.addEventListener("click", function () {
        openDeleteDialog(button.dataset.field);
      });
    });
    if (el.deleteCancel) el.deleteCancel.addEventListener("click", closeDeleteDialog);
    if (el.deleteConfirm) el.deleteConfirm.addEventListener("click", handleConfirmDelete);
    if (el.deleteDialog) {
      el.deleteDialog.addEventListener("close", function () {
        state.pendingField = null;
      });
    }
  }

  function init() {
    bindEvents();
    loadMember();
  }

  window.MilkSecMemberProfile = Object.freeze({
    reload: loadMember,
  });

  init();
})();
