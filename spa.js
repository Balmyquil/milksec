(function () {
  "use strict";

  const root = document.getElementById("spa-root");
  if (!root) return;

  const VIEWS = {
    app: {
      templateId: "view-app",
      scripts: ["/console.js"],
      title: "主界面 // MilkSec",
      bodyClass: "",
    },
    login: {
      templateId: "view-login",
      scripts: ["/login.js"],
      title: "成员登录 / 注册 // MilkSec",
      bodyClass: "login-page",
    },
    report: {
      templateId: "view-report",
      scripts: ["/report.js"],
      title: "成员作风举报 // MilkSec",
      bodyClass: "",
    },
    profile: {
      templateId: "view-profile",
      scripts: ["/profile.js", "/site.js", "/member.js"],
      title: "成员主页 // MilkSec",
      bodyClass: "",
    },
  };

  const cache = new Map();
  let current = null;
  let navigationToken = 0;

  function resolveRoute(pathname) {
    const path = pathname || "/";
    if (
      path === "/" ||
      path === "/index.html" ||
      path === "/app" ||
      path === "/app.html"
    ) {
      return { name: "app", canonical: "/" };
    }
    if (path === "/login" || path === "/login.html") {
      return { name: "login", canonical: "/login" };
    }
    if (path === "/report" || path === "/report.html") {
      return { name: "report", canonical: "/report" };
    }
    const uidMatch = path.match(/^\/([1-9][0-9]{0,18})\/?$/);
    if (uidMatch) {
      return {
        name: "profile",
        canonical: "/" + uidMatch[1],
        uid: uidMatch[1],
      };
    }
    return null;
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        reject(new Error("页面脚本加载失败：" + src));
      };
      document.head.appendChild(script);
    });
  }

  function createEntry(name) {
    const def = VIEWS[name];
    const template = document.getElementById(def.templateId);
    if (!template) throw new Error("找不到页面模板：" + def.templateId);
    const wrap = document.createElement("div");
    wrap.className = "spa-view";
    wrap.setAttribute("data-spa-view", name);
    wrap.appendChild(template.content.cloneNode(true));
    return {
      wrap: wrap,
      def: def,
      loaded: false,
      loading: null,
      title: def.title,
      scrollY: 0,
    };
  }

  async function showRoute(route) {
    const token = ++navigationToken;
    const previous = current;
    if (previous) {
      const previousEntry = cache.get(previous.name);
      if (previousEntry) {
        previousEntry.title = document.title || previousEntry.title;
        previousEntry.scrollY = window.scrollY;
        if (previousEntry.wrap.parentNode) previousEntry.wrap.remove();
      }
    }

    let entry = cache.get(route.name);
    const isNew = !entry;
    if (!entry) {
      entry = createEntry(route.name);
      cache.set(route.name, entry);
    }

    root.replaceChildren(entry.wrap);
    if (
      window.MilkSecMemberSearch &&
      typeof window.MilkSecMemberSearch.mountAll === "function"
    ) {
      window.MilkSecMemberSearch.mountAll();
    }
    document.body.className = entry.def.bodyClass || "";
    current = { name: route.name, uid: route.uid || null };
    if (isNew) document.title = entry.def.title;

    if (!entry.loaded) {
      if (!entry.loading) {
        entry.loading = (async function () {
          try {
            for (const src of entry.def.scripts) {
              await loadScript(src);
            }
            entry.loaded = true;
          } catch (error) {
            entry.loading = null;
            throw error;
          }
        })();
      }
      try {
        await entry.loading;
      } catch (error) {
        if (token !== navigationToken) return;
        console.error(error);
        root.textContent = "页面资源加载失败，请刷新后重试。";
        return;
      }
      if (token !== navigationToken) return;
      entry.title = document.title;
    } else {
      document.title = entry.title || entry.def.title;
    }

    if (route.name === "profile") {
      if (!isNew && window.MilkSecMemberProfile && typeof window.MilkSecMemberProfile.reload === "function") {
        window.MilkSecMemberProfile.reload();
      }
    }

    const changedProfile =
      route.name === "profile" &&
      previous &&
      previous.name === "profile" &&
      previous.uid !== route.uid;
    const restoreScroll = isNew || changedProfile ? 0 : entry.scrollY || 0;
    window.requestAnimationFrame(function () {
      window.scrollTo(0, restoreScroll);
    });
  }

  function navigate(target, options) {
    const settings = options || {};
    const url = new URL(target, window.location.origin);
    const route = resolveRoute(url.pathname);
    if (!route) {
      window.location.href = url.href;
      return;
    }
    const canonical = route.canonical + url.search + url.hash;
    if (settings.replace) {
      window.history.replaceState(null, "", canonical);
    } else {
      window.history.pushState(null, "", canonical);
    }
    showRoute(route);
  }

  document.addEventListener("click", function (event) {
    if (event.defaultPrevented) return;
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const anchor = event.target.closest("a[href]");
    if (!anchor) return;
    if (anchor.target && anchor.target !== "_self") return;
    if (anchor.hasAttribute("download")) return;
    const raw = anchor.getAttribute("href");
    if (!raw || raw.charAt(0) === "#") return;
    if (/^(mailto:|tel:|javascript:)/i.test(raw)) return;
    const url = new URL(anchor.href, window.location.href);
    if (url.origin !== window.location.origin) return;
    const route = resolveRoute(url.pathname);
    if (!route) return;
    event.preventDefault();
    navigate(url.pathname + url.search + url.hash);
  });

  window.addEventListener("popstate", function () {
    const route = resolveRoute(window.location.pathname);
    if (!route) {
      window.location.reload();
      return;
    }
    showRoute(route);
  });

  window.addEventListener("milksec:profile-updated", function (event) {
    if (window.__MILKSEC_ACCOUNT__ && event.detail) {
      window.__MILKSEC_ACCOUNT__ = Object.assign(
        {},
        window.__MILKSEC_ACCOUNT__,
        event.detail
      );
    }
  });

  function primeAccount() {
    const injected = window.__MILKSEC_ACCOUNT__;
    if (injected && injected.id && injected.username) {
      if (
        window.AuthAPI &&
        typeof window.AuthAPI.cacheAccount === "function"
      ) {
        window.AuthAPI.cacheAccount(injected);
      }
      return;
    }
    if (
      window.AuthAPI &&
      typeof window.AuthAPI.getCachedAccount === "function"
    ) {
      const cached = window.AuthAPI.getCachedAccount();
      if (cached) {
        window.__MILKSEC_ACCOUNT__ = cached;
        window.__MILKSEC_ACCOUNT_FROM_CACHE__ = true;
      }
    }
  }

  function init() {
    primeAccount();
    const path = window.location.pathname;
    if (path === "/introduce" || path === "/introduce.html") {
      window.location.replace("/introduce");
      return;
    }
    let route = resolveRoute(path);
    if (!route) {
      window.location.replace("/");
      return;
    }
    const canonical = route.canonical + window.location.search + window.location.hash;
    if (canonical !== path + window.location.search + window.location.hash) {
      window.history.replaceState(null, "", canonical);
    }
    showRoute(route);
  }

  window.MilkSecSPA = Object.freeze({
    navigate: navigate,
    resolveRoute: resolveRoute,
  });

  init();
})();
