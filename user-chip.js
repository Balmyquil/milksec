(function () {
  "use strict";

  const chips = new Set();

  function collectChips() {
    document.querySelectorAll("[data-user-chip]").forEach(function (chip) {
      chips.add(chip);
    });
  }

  function updateChip(chip, account) {
    const avatar = chip.querySelector("[data-user-avatar]");
    const nameNode = chip.querySelector("[data-user-name]");
    if (!account) {
      chip.removeAttribute("data-user-uid");
      chip.setAttribute("href", "index.html");
      chip.title = "查看我的主页";
      if (nameNode) nameNode.textContent = "";
      if (avatar) {
        avatar.classList.remove("has-image");
        avatar.style.backgroundImage = "";
        avatar.textContent = "M";
      }
      return;
    }

    const label =
      String(account.displayName || "").trim() ||
      String(account.username || "成员");
    const uid = account.uid == null ? "" : String(account.uid);
    if (uid) {
      chip.setAttribute("data-user-uid", uid);
      chip.setAttribute("href", "/" + encodeURIComponent(uid));
      chip.title = "查看我的主页：" + label;
    } else {
      chip.removeAttribute("data-user-uid");
      chip.setAttribute("href", "index.html");
      chip.title = "查看我的主页";
    }
    if (nameNode) nameNode.textContent = label;

    if (avatar) {
      const url = typeof account.avatarUrl === "string" ? account.avatarUrl.trim() : "";
      if (url && /^https?:\/\//i.test(url)) {
        avatar.classList.add("has-image");
        avatar.style.backgroundImage =
          'url("' + url.replace(/["\\\n\r]/g, encodeURIComponent) + '")';
        avatar.textContent = "";
      } else {
        avatar.classList.remove("has-image");
        avatar.style.backgroundImage = "";
        avatar.textContent = Array.from(label || "M")[0].toUpperCase();
      }
    }
  }

  function render(account) {
    collectChips();
    chips.forEach(function (chip) {
      updateChip(chip, account);
    });
  }

  document.addEventListener("click", function (event) {
    const chip = event.target.closest("[data-user-chip]");
    if (!chip) return;
    const uid = chip.getAttribute("data-user-uid");
    if (!uid) return;
    const match = window.location.pathname.match(/^\/([1-9][0-9]{0,18})\/?$/);
    const isOwnProfile = Boolean(match && match[1] === uid);
    if (
      isOwnProfile &&
      window.ProfileUI &&
      typeof window.ProfileUI.open === "function"
    ) {
      event.preventDefault();
      window.ProfileUI.open();
    }
  });

  window.addEventListener("milksec:profile-updated", function (event) {
    if (event.detail) render(event.detail);
  });

  window.MilkSecUserChip = Object.freeze({
    render: render,
  });
})();
