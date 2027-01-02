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
    certSection: document.getElementById("memberCertSection"),
    certTags: document.getElementById("memberCertTags"),
    certEmpty: document.getElementById("memberCertEmpty"),
    certAdmin: document.getElementById("memberCertAdmin"),
    certForm: document.getElementById("memberCertForm"),
    certInput: document.getElementById("memberCertInput"),
    certSubmit: document.getElementById("memberCertSubmit"),
    certCancel: document.getElementById("memberCertCancel"),
    certError: document.getElementById("memberCertError"),
    certLimit: document.getElementById("memberCertLimit"),
    certAdminList: document.getElementById("memberCertAdminList"),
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
    certEditingId: null,
    certBusy: false,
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

  function canManageCertifications() {
    return Boolean(state.account && Number(state.account.roleLevel || 0) >= 4);
  }

  function clearCertError() {
    if (!el.certError) return;
    el.certError.textContent = "";
    el.certError.hidden = true;
  }

  function showCertError(message) {
    if (!el.certError) return;
    el.certError.textContent = message || "";
    el.certError.hidden = !message;
  }

  function setCertBusy(busy) {
    state.certBusy = Boolean(busy);
    [el.certInput, el.certSubmit, el.certCancel].forEach(function (node) {
      if (node) node.disabled = state.certBusy;
    });
    if (el.certSubmit) el.certSubmit.classList.toggle("is-loading", state.certBusy);
  }

  function resetCertForm() {
    state.certEditingId = null;
    if (el.certInput) el.certInput.value = "";
    if (el.certSubmit) el.certSubmit.textContent = "添加认证";
    if (el.certCancel) el.certCancel.hidden = true;
    clearCertError();
  }

  function renderCertifications() {
    const certs =
      state.member && Array.isArray(state.member.certifications)
        ? state.member.certifications
        : [];
    const canManage = canManageCertifications();
    if (el.certSection) el.certSection.hidden = !canManage && certs.length === 0;
    if (el.certTags) {
      el.certTags.replaceChildren();
      certs.forEach(function (cert) {
        const tag = document.createElement("span");
        tag.className = "member-cert-tag";
        tag.textContent = cert.label || "";
        el.certTags.appendChild(tag);
      });
      el.certTags.hidden = certs.length === 0;
    }
    if (el.certEmpty) el.certEmpty.hidden = certs.length > 0 || !canManage;
    if (el.certAdmin) el.certAdmin.hidden = !canManage;
    if (el.certLimit) {
      el.certLimit.hidden = !(canManage && certs.length >= 3 && !state.certEditingId);
    }
    if (el.certForm) {
      el.certForm.hidden = !canManage || (certs.length >= 3 && !state.certEditingId);
    }
    if (state.certEditingId) {
      const editingExists = certs.some(function (cert) {
        return cert.id === state.certEditingId;
      });
      if (!editingExists) resetCertForm();
    }
    if (el.certAdminList) {
      el.certAdminList.replaceChildren();
      certs.forEach(function (cert) {
        const row = document.createElement("div");
        row.className = "member-cert-row";
        const label = document.createElement("span");
        label.className = "member-cert-tag";
        label.textContent = cert.label || "";
        const actions = document.createElement("div");
        actions.className = "member-cert-row-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "member-cert-btn";
        edit.setAttribute("data-cert-edit", cert.id || "");
        edit.textContent = "修改";
        const del = document.createElement("button");
        del.type = "button";
        del.className = "member-cert-btn is-danger";
        del.setAttribute("data-cert-delete", cert.id || "");
        del.textContent = "删除";
        actions.append(edit, del);
        row.append(label, actions);
        el.certAdminList.appendChild(row);
      });
    }
  }

  function handleCertSubmit(event) {
    event.preventDefault();
    if (state.certBusy || !state.member) return;
    const label = el.certInput.value.trim();
    if (!label) {
      showCertError("请输入认证标签。");
      el.certInput.focus();
      return;
    }
    if (Array.from(label).length > 24) {
      showCertError("认证标签不能超过 24 个字符。");
      return;
    }
    const certs = Array.isArray(state.member.certifications)
      ? state.member.certifications
      : [];
    if (!state.certEditingId && certs.length >= 3) {
      showCertError("每位成员最多只能有 3 个认证。");
      return;
    }
    if (!state.member.uid) {
      showCertError("成员 UID 缺失，无法保存认证。");
      return;
    }
    if (typeof AuthAPI === "undefined" || !AuthAPI.adminAddCertification) {
      showCertError("认证功能还没有加载好，请刷新页面后再试。");
      return;
    }
    const editingId = state.certEditingId;
    let action;
    try {
      action = editingId
        ? AuthAPI.adminUpdateCertification(state.member.uid, editingId, label)
        : AuthAPI.adminAddCertification(state.member.uid, label);
    } catch (error) {
      showCertError(error && error.message ? error.message : "保存认证失败，请稍后重试。");
      return;
    }
    showCertError("");
    setCertBusy(true);
    Promise.resolve(action)
      .then(function (member) {
        resetCertForm();
        if (member) renderMember(member);
        showToast(editingId ? "认证已修改。" : "认证已添加。", "success");
      })
      .catch(function (error) {
        const message = error && error.message ? error.message : "保存认证失败，请稍后重试。";
        showCertError(message);
        showToast(message, "error");
      })
      .then(function () {
        setCertBusy(false);
      });
  }

  function handleCertAdminClick(event) {
    const editButton = event.target.closest("[data-cert-edit]");
    const deleteButton = event.target.closest("[data-cert-delete]");
    if (!editButton && !deleteButton) return;
    if (state.certBusy || !state.member) return;
    const certs = Array.isArray(state.member.certifications)
      ? state.member.certifications
      : [];

    if (editButton) {
      const id = editButton.getAttribute("data-cert-edit");
      const cert = certs.find(function (item) { return item.id === id; });
      if (!cert) return;
      state.certEditingId = id;
      el.certInput.value = cert.label || "";
      el.certSubmit.textContent = "保存修改";
      el.certCancel.hidden = false;
      if (el.certLimit) el.certLimit.hidden = true;
      if (el.certForm) el.certForm.hidden = false;
      clearCertError();
      el.certInput.focus();
      el.certInput.select();
      return;
    }

    const id = deleteButton.getAttribute("data-cert-delete");
    if (!id) return;
    if (!window.confirm("确定删除这个认证吗？")) return;
    if (typeof AuthAPI === "undefined" || !AuthAPI.adminDeleteCertification) {
      showCertError("认证功能还没有加载好，请刷新页面后再试。");
      return;
    }
    setCertBusy(true);
    showCertError("");
    Promise.resolve(AuthAPI.adminDeleteCertification(state.member.uid, id))
      .then(function (member) {
        if (state.certEditingId === id) resetCertForm();
        if (member) renderMember(member);
        showToast("认证已删除。", "success");
      })
      .catch(function (error) {
        showCertError(error && error.message ? error.message : "删除认证失败，请稍后重试。");
      })
      .then(function () {
        setCertBusy(false);
      });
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
    member.certifications = Array.isArray(member.certifications)
      ? member.certifications
      : [];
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
    renderCertifications();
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
    resetCertForm();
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
      if (state.member) renderCertifications();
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
    if (el.certForm) el.certForm.addEventListener("submit", handleCertSubmit);
    if (el.certCancel) {
      el.certCancel.addEventListener("click", function () {
        resetCertForm();
        renderCertifications();
      });
    }
    if (el.certAdminList) el.certAdminList.addEventListener("click", handleCertAdminClick);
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
