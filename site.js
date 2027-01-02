(function () {
  "use strict";

  const topbar = document.getElementById("topbar");
  const navGuest = document.getElementById("navGuest");
  const navUser = document.getElementById("navUser");
  const navLogout = document.getElementById("navLogout");
  let loggingOut = false;
  let currentAccount = null;
  let offline = false;
  window.MILKSEC_SITE_ACCOUNT = null;

  function applyAccount(account) {
    currentAccount = account || null;
    window.MILKSEC_SITE_ACCOUNT = currentAccount;
    try {
      window.dispatchEvent(new CustomEvent("milksec:account-ready", { detail: currentAccount }));
    } catch (_) {}
    const loggedIn = Boolean(account);
    navGuest.hidden = loggedIn;
    navUser.hidden = !loggedIn;
    if (!loggedIn) navLogout.disabled = false;
    if (window.MilkSecUserChip) window.MilkSecUserChip.render(currentAccount);
  }

  if (window.ProfileUI) {
    window.ProfileUI.init({
      getAccount: function () {
        return currentAccount;
      },
      onUpdated: function (account) {
        applyAccount(account);
      },
    });
  }

  function syncHeader() {
    if (typeof AuthAPI === "undefined" || !AuthAPI.me) return;
    const cached =
      typeof AuthAPI.getCachedAccount === "function"
        ? AuthAPI.getCachedAccount()
        : null;
    if (cached) applyAccount(cached);
    AuthAPI.me()
      .then(function (account) {
        leaveOfflineMode();
        applyAccount(account);
      })
      .catch(function () {
        enterOfflineMode();
        if (!cached) applyAccount(null);
      });
  }

  function updateStatusTexts(isOffline) {
    const eyebrow = document.getElementById("eyebrowText");
    if (eyebrow) {
      eyebrow.textContent = isOffline
        ? "SYSTEM OFFLINE · 终端未连接"
        : "SYSTEM ONLINE · 成员终端在线";
    }
    document.querySelectorAll(".term-state").forEach(function (node) {
      node.textContent = isOffline ? "OFFLINE" : "ONLINE";
    });
    const terminalStatus = document.getElementById("heroTerminalStatus");
    if (terminalStatus) {
      terminalStatus.textContent = isOffline
        ? "OFFLINE · 终端未连接"
        : "OPEN FOR CURIOUS MINDS";
    }
  }

  function enterOfflineMode() {
    offline = true;
    document.body.classList.add("is-offline");
    updateStatusTexts(true);
  }

  function leaveOfflineMode() {
    if (!offline) return;
    offline = false;
    document.body.classList.remove("is-offline");
    updateStatusTexts(false);
  }

  function handleLogout() {
    if (loggingOut) return;
    loggingOut = true;
    navLogout.disabled = true;
    Promise.resolve(AuthAPI.logout())
      .then(function () {
        window.location.reload();
      })
      .catch(function () {
        loggingOut = false;
        navLogout.disabled = false;
      });
  }

  function updateTreeFades() {
    document.querySelectorAll(".tree-scroll").forEach(function (node) {
      node.classList.toggle("is-overflowing", node.scrollWidth > node.clientWidth + 1);
    });
  }

  window.requestAnimationFrame(updateTreeFades);
  window.addEventListener("resize", updateTreeFades, { passive: true });
  window.addEventListener("load", updateTreeFades, { once: true });

  navLogout.addEventListener("click", handleLogout);
  window.addEventListener(
    "scroll",
    function () {
      topbar.classList.toggle("is-scrolled", window.scrollY > 8);
    },
    { passive: true }
  );
  topbar.classList.toggle("is-scrolled", window.scrollY > 8);
  syncHeader();
})();
