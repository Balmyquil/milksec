(function () {
  "use strict";

  const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
  const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

  const DIALOG_HTML = [
    '<dialog class="profile-dialog" id="profileDialog" aria-labelledby="profileDialogTitle">',
    '  <form class="profile-form" id="profileForm" novalidate>',
    '    <div class="profile-dialog-head">',
    '      <div>',
    '        <p class="console-kicker">PROFILE / 个人资料</p>',
    '        <h2 id="profileDialogTitle">修改昵称和头像</h2>',
    '      </div>',
    '      <button type="button" class="profile-close" id="profileClose" aria-label="关闭">',
    '        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    '      </button>',
    '    </div>',
    '    <div class="profile-avatar-row">',
    '      <div class="profile-avatar-preview" id="profileAvatarPreview" aria-hidden="true">M</div>',
    '      <div class="profile-avatar-actions">',
    '        <button type="button" class="btn btn-outline profile-pick-btn" id="avatarPickButton">选择图片</button>',
    '        <input class="profile-file-input" id="avatarInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" tabindex="-1" aria-hidden="true">',
    '        <p class="profile-hint">支持 JPG、PNG、WebP、GIF、AVIF，最大 4MB；上传后自动压缩为 256×256 WebP。</p>',
    '        <p class="profile-file-name" id="avatarFileName"></p>',
    '      </div>',
    '    </div>',
    '    <div class="field profile-field">',
    '      <div class="field-top">',
    '        <label for="displayNameInput">昵称</label>',
    '        <span class="field-hint">最多 24 个字符</span>',
    '      </div>',
    '      <div class="input-wrap">',
    '        <input id="displayNameInput" name="displayName" type="text" maxlength="24" autocomplete="nickname" placeholder="留空则使用用户名" aria-describedby="displayNameHint">',
    '      </div>',
    '      <p class="profile-hint profile-name-hint" id="displayNameHint">留空保存后，显示名会回到账号名（<span id="profileUsernameHint">—</span>）。</p>',
    '    </div>',
    '    <div class="field profile-field">',
    '      <div class="field-top">',
    '        <label for="profileBioInput">个人简介</label>',
    '        <span class="field-hint">最多 300 字</span>',
    '      </div>',
    '      <textarea id="profileBioInput" name="bio" maxlength="300" rows="3" placeholder="介绍一下自己，支持换行…"></textarea>',
    '    </div>',
    '    <p class="profile-error" id="profileError" role="alert" hidden></p>',
    '    <div class="profile-actions">',
    '      <button type="button" class="btn btn-outline" id="profileCancel">取消</button>',
    '      <button type="submit" class="btn btn-primary" id="profileSave">保存</button>',
    '    </div>',
    '  </form>',
    '</dialog>',
  ].join("\n");

  const el = {};
  const state = {
    account: null,
    saving: false,
    file: null,
    previewUrl: null,
  };
  let options = {
    getAccount: function () {
      return null;
    },
    onUpdated: function () {},
  };
  let initialized = false;
  let toastTimer = null;

  function ensureDialog() {
    if (document.getElementById("profileDialog")) return;
    const holder = document.createElement("div");
    holder.innerHTML = DIALOG_HTML;
    const dialog = holder.firstElementChild;
    if (dialog) document.body.appendChild(dialog);
  }

  function bindElements() {
    el.profileDialog = document.getElementById("profileDialog");
    el.profileForm = document.getElementById("profileForm");
    el.profileClose = document.getElementById("profileClose");
    el.profileCancel = document.getElementById("profileCancel");
    el.profileSave = document.getElementById("profileSave");
    el.profileError = document.getElementById("profileError");
    el.profileAvatarPreview = document.getElementById("profileAvatarPreview");
    el.avatarPickButton = document.getElementById("avatarPickButton");
    el.avatarInput = document.getElementById("avatarInput");
    el.avatarFileName = document.getElementById("avatarFileName");
    el.displayNameInput = document.getElementById("displayNameInput");
    el.profileUsernameHint = document.getElementById("profileUsernameHint");
    el.profileBioInput = document.getElementById("profileBioInput");
  }

  function showToast(message, tone) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle("is-error", tone === "error");
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("show");
    }, 3200);
  }

  function displayLabel(account) {
    return (account.displayName || "").trim() || account.username;
  }

  function avatarCssUrl(url) {
    return 'url("' + String(url).replace(/["\\\n\r]/g, encodeURIComponent) + '")';
  }

  function applyPreviewVisual(label, avatarUrl) {
    const host = el.profileAvatarPreview;
    if (!host) return;
    if (avatarUrl) {
      host.classList.add("has-image");
      host.style.backgroundImage = avatarCssUrl(avatarUrl);
      host.textContent = "";
    } else {
      host.classList.remove("has-image");
      host.style.backgroundImage = "";
      host.textContent = Array.from(label || "M")[0].toUpperCase();
    }
  }

  function showProfileError(message) {
    el.profileError.textContent = message || "";
    el.profileError.hidden = !message;
  }

  function revokeProfilePreview() {
    if (state.previewUrl) {
      URL.revokeObjectURL(state.previewUrl);
      state.previewUrl = null;
    }
  }

  function resetProfileFile() {
    revokeProfilePreview();
    state.file = null;
    el.avatarInput.value = "";
    el.avatarFileName.textContent = "";
  }

  function refreshProfilePreview() {
    if (!state.account) return;
    applyPreviewVisual(
      displayLabel(state.account),
      state.previewUrl || state.account.avatarUrl
    );
  }

  function setProfileBusy(busy) {
    state.saving = busy;
    el.profileClose.disabled = busy;
    el.profileCancel.disabled = busy;
    el.avatarPickButton.disabled = busy;
    el.avatarInput.disabled = busy;
    el.displayNameInput.disabled = busy;
    el.profileBioInput.disabled = busy;
    el.profileSave.disabled = busy;
    el.profileSave.classList.toggle("is-loading", busy);
    el.profileSave.textContent = busy ? "保存中…" : "保存";
  }

  function open(account) {
    if (!initialized) return;
    const current = account || options.getAccount();
    if (!current || state.saving) return;
    state.account = current;
    resetProfileFile();
    setProfileBusy(false);
    showProfileError("");
    el.displayNameInput.value = current.displayName || "";
    el.profileUsernameHint.textContent = current.username || "—";
    el.profileBioInput.value = current.bio || "";
    refreshProfilePreview();
    if (typeof el.profileDialog.showModal === "function") {
      if (!el.profileDialog.open) el.profileDialog.showModal();
    } else {
      el.profileDialog.setAttribute("open", "");
    }
    window.setTimeout(function () {
      el.displayNameInput.focus();
      el.displayNameInput.select();
    }, 30);
  }

  function handleProfileClosed() {
    resetProfileFile();
    showProfileError("");
    if (state.account) refreshProfilePreview();
  }

  function close() {
    if (!initialized || state.saving) return;
    if (typeof el.profileDialog.close === "function") {
      if (el.profileDialog.open) el.profileDialog.close();
    } else {
      el.profileDialog.removeAttribute("open");
      handleProfileClosed();
    }
  }

  function handleAvatarPick() {
    if (state.saving) return;
    el.avatarInput.click();
  }

  function handleAvatarChange() {
    const file = el.avatarInput.files && el.avatarInput.files[0];
    if (!file) return;
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      showProfileError("只支持 JPG、PNG、WebP、GIF 或 AVIF 图片。");
      el.avatarInput.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showProfileError("图片不能超过 4MB，请压缩后再上传。");
      el.avatarInput.value = "";
      return;
    }
    revokeProfilePreview();
    state.file = file;
    state.previewUrl = URL.createObjectURL(file);
    el.avatarFileName.textContent = file.name + " · " + formatBytes(file.size);
    showProfileError("");
    refreshProfilePreview();
  }

  function formatBytes(value) {
    if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, "") + " MB";
    return Math.max(1, Math.round(value / 1024)) + " KB";
  }

  async function handleProfileSubmit(event) {
    event.preventDefault();
    if (state.saving || !state.account) return;

    const cleaned = el.displayNameInput.value
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (Array.from(cleaned).length > 24) {
      showProfileError("昵称不能超过 24 个字符。");
      return;
    }
    const bio = el.profileBioInput.value
      .replace(/\r\n?/g, "\n")
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
      .trim();
    if (Array.from(bio).length > 300) {
      showProfileError("个人简介不能超过 300 个字。");
      return;
    }

    const currentName = (state.account.displayName || "").trim();
    const nameChanged = cleaned !== currentName;
    const bioChanged = bio !== (state.account.bio || "").trim();
    const file = state.file;
    if (!nameChanged && !bioChanged && !file) {
      close();
      showToast("没有需要保存的修改。", "success");
      return;
    }

    showProfileError("");
    setProfileBusy(true);
    try {
      let account = state.account;
      if (nameChanged || bioChanged) {
        account = await AuthAPI.updateProfile(cleaned, bio);
        if (!account) throw new Error("资料保存失败，请稍后重试。");
        state.account = account;
        notifyUpdated(account);
      }
      if (file) {
        account = await AuthAPI.uploadAvatar(file);
        if (!account) throw new Error("头像上传失败，请稍后重试。");
        state.account = account;
        state.file = null;
        notifyUpdated(account);
      }
      setProfileBusy(false);
      close();
      showToast("个人资料已更新。", "success");
    } catch (error) {
      const message = error && error.message ? error.message : "保存失败，请稍后重试。";
      showProfileError(message);
    } finally {
      if (state.saving) setProfileBusy(false);
    }
  }

  function notifyUpdated(account) {
    options.onUpdated(account);
    try {
      window.dispatchEvent(new CustomEvent("milksec:profile-updated", { detail: account }));
    } catch (_) {}
  }

  function init(config) {
    if (typeof config === "object" && config) {
      options = Object.assign({}, options, config);
    }
    ensureDialog();
    bindElements();
    if (!el.profileDialog || initialized) return;
    initialized = true;
    el.profileClose.addEventListener("click", close);
    el.profileCancel.addEventListener("click", close);
    el.avatarPickButton.addEventListener("click", handleAvatarPick);
    el.avatarInput.addEventListener("change", handleAvatarChange);
    el.profileForm.addEventListener("submit", handleProfileSubmit);
    el.profileDialog.addEventListener("close", handleProfileClosed);
    el.profileDialog.addEventListener("cancel", function (event) {
      if (state.saving) event.preventDefault();
    });
    el.profileDialog.addEventListener("click", function (event) {
      if (event.target === el.profileDialog) close();
    });
  }

  window.ProfileUI = Object.freeze({
    init: init,
    open: open,
    close: close,
  });
})();
