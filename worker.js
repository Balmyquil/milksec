import { createApiHandler } from "./netlify/functions/api.mjs";

function scriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

async function loadAppTemplate(request, env) {
  for (const assetPath of ["/app", "/app.html"]) {
    const response = await env.ASSETS.fetch(
      new Request(new URL(assetPath, request.url).toString(), {
        method: "GET",
        headers: { Accept: "text/html" },
      })
    );
    if (response.ok) return await response.text();
  }
  return null;
}

async function renderAppPage(request, env) {
  const api = createApiHandler(env);
  const meRequest = new Request(new URL("/api/me", request.url).toString(), {
    method: "GET",
    headers: request.headers,
  });
  const meResponse = await api(meRequest);

  if (meResponse.status === 401) {
    return Response.redirect(
      new URL("/login.html?next=app.html", request.url).toString(),
      302
    );
  }

  const template = await loadAppTemplate(request, env);
  const headers = {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (!template) {
    return new Response("主界面暂时不可用，请稍后重试。", { status: 503, headers });
  }

  if (!meResponse.ok) {
    return new Response(template, { status: 200, headers });
  }

  let payload = null;
  try {
    payload = await meResponse.json();
  } catch (_) {
    payload = null;
  }
  const user = payload && payload.user;
  if (!user) {
    return new Response(template, { status: 200, headers });
  }

  const initialScript = `<script>window.__MILKSEC_ACCOUNT__=${scriptJson(user)};</script>`;
  const html = template.includes("</head>")
    ? template.replace("</head>", `${initialScript}\n</head>`)
    : `${initialScript}\n${template}`;
  return new Response(html, { status: 200, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/app" || url.pathname === "/app.html") {
      return renderAppPage(request, env);
    }
    if (url.pathname.startsWith("/api/")) {
      return createApiHandler(env)(request);
    }
    return env.ASSETS.fetch(request);
  },
};
