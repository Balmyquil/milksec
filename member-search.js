(function () {
  "use strict";

  const ROOT_SELECTOR = "[data-member-search]";
  const MARKUP = [
    '<span class="topbar-search-icon" aria-hidden="true">',
    '  <svg viewBox="0 0 24 24" fill="none">',
    '    <circle cx="10.8" cy="10.8" r="6.2" stroke="currentColor" stroke-width="1.7"/>',
    '    <path d="m15.5 15.5 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
    '  </svg>',
    '</span>',
    '<input type="search" placeholder="搜索成员：昵称 / UID / UUID / 用户名" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64" aria-label="搜索成员" aria-autocomplete="list" aria-expanded="false">',
    '<ul class="report-user-results topbar-search-results" role="listbox" aria-label="成员搜索结果" hidden></ul>',
  ].join("");
  let resultsCounter = 0;

  function applyAvatarVisual(node, member) {
    const label = member.displayName || member.username || "M";
    const avatarUrl = typeof member.avatarUrl === "string" ? member.avatarUrl.trim() : "";
    if (avatarUrl && /^https?:\/\//i.test(avatarUrl)) {
      node.classList.add("has-image");
      node.style.backgroundImage =
        'url("' + avatarUrl.replace(/["\\\n\r]/g, encodeURIComponent) + '")';
      node.textContent = "";
    } else {
      node.classList.remove("has-image");
      node.style.backgroundImage = "";
      node.textContent = Array.from(label)[0].toUpperCase();
    }
  }

  function initRoot(root) {
    if (root.getAttribute("data-member-search-ready") === "1") return;
    root.setAttribute("data-member-search-ready", "1");
    root.classList.add("topbar-search");
    root.innerHTML = MARKUP;

    const input = root.querySelector("input");
    const results = root.querySelector("[role='listbox']");
    if (!input || !results) return;
    results.id = "member-search-results-" + (++resultsCounter);
    input.setAttribute("aria-controls", results.id);

    const local = {
      timer: null,
      seq: 0,
      members: [],
    };

    function hideResults() {
      results.hidden = true;
      results.replaceChildren();
      input.setAttribute("aria-expanded", "false");
    }

    function showMessage(message) {
      const item = document.createElement("li");
      item.className = "report-user-empty";
      item.textContent = message;
      results.replaceChildren(item);
      results.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    function renderMembers(members) {
      if (!members.length) {
        showMessage("没有找到匹配的成员。");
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
        applyAvatarVisual(avatar, member);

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
      results.replaceChildren(fragment);
      results.hidden = false;
      input.setAttribute("aria-expanded", "true");
    }

    function runSearch(query) {
      if (typeof AuthAPI === "undefined" || typeof AuthAPI.searchMembers !== "function") {
        showMessage("成员搜索功能还没有加载好，请刷新页面后再试。");
        return;
      }
      const seq = ++local.seq;
      Promise.resolve(AuthAPI.searchMembers(query))
        .then(function (members) {
          if (seq !== local.seq) return;
          local.members = Array.isArray(members) ? members : [];
          renderMembers(local.members);
        })
        .catch(function (error) {
          if (seq !== local.seq) return;
          local.members = [];
          if (error && error.code === "UNAUTHENTICATED") {
            showMessage("登录后可使用成员搜索。");
            return;
          }
          const message = error && error.message ? error.message : "搜索成员失败，请稍后重试。";
          showMessage(message);
        });
    }

    input.addEventListener("input", function () {
      window.clearTimeout(local.timer);
      local.seq += 1;
      const query = input.value.trim();
      if (!query) {
        local.members = [];
        hideResults();
        return;
      }
      showMessage("正在搜索…");
      local.timer = window.setTimeout(function () {
        runSearch(query);
      }, 220);
    });

    input.addEventListener("keydown", function (event) {
      const first = results.querySelector("[data-member-uid]");
      if (event.key === "Escape") {
        hideResults();
        return;
      }
      if (event.key === "ArrowDown" && first) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.key === "Enter" && first && !results.hidden) {
        event.preventDefault();
        first.click();
      }
    });

    results.addEventListener("click", function (event) {
      const button = event.target.closest("[data-member-uid]");
      if (!button) return;
      const uid = button.getAttribute("data-member-uid");
      if (!uid) return;
      hideResults();
      const target = "/" + encodeURIComponent(uid);
      if (window.MilkSecSPA && typeof window.MilkSecSPA.navigate === "function") {
        window.MilkSecSPA.navigate(target);
      } else {
        window.location.assign(target);
      }
    });

    results.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        hideResults();
        input.focus();
      }
    });

    document.addEventListener("click", function (event) {
      if (!root.contains(event.target)) hideResults();
    });
  }

  function mountAll() {
    document.querySelectorAll(ROOT_SELECTOR).forEach(initRoot);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  } else {
    mountAll();
  }

  window.MilkSecMemberSearch = Object.freeze({
    mountAll: mountAll,
    refresh: mountAll,
  });
})();
