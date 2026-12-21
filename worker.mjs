import { passkeys } from "./passkeys.mjs";
import { release } from "./release.mjs";
import { metrics } from "./metrics.mjs";
import { auth, session } from "./auth.mjs";
import { generate } from "./ai.mjs";
import { builderAPI } from "./builder.mjs";
import { admission, gate, record, throttle } from "./guards.mjs";
import { previewCode } from "./dist/engine.js";
const previewHash = async () =>
  btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(previewCode),
        ),
      ),
    ),
  );
export default {
  async scheduled(controller, env) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM operations WHERE created<?").bind(
        Date.now() - 30 * 86400000,
      ),
      env.DB.prepare(
        "DELETE FROM project_history WHERE project IN (SELECT id FROM projects WHERE deleted=1 AND updated<?)",
      ).bind(Date.now() - 30 * 86400000),
      env.DB.prepare("DELETE FROM projects WHERE deleted=1 AND updated<?").bind(
        Date.now() - 30 * 86400000,
      ),
    ]);
    for (const table of [
      "sessions",
      "admin_sessions",
      "challenges",
      "throttles",
    ])
      await env.DB.prepare("DELETE FROM " + table + " WHERE expires<=?")
        .bind(Date.now())
        .run();
    await env.DB.prepare(
      "DELETE FROM visits WHERE last_day < date('now','-30 days')",
    ).run();
    await env.DB.prepare("DELETE FROM releases WHERE expires<?")
      .bind(Date.now() - 2592000000)
      .run();
  },
  async fetch(req, env) {
    try {
      const result = await route(req, env);
      const h = new Headers(result.headers);
      h.set("X-Content-Type-Options", "nosniff");
      h.set("X-Frame-Options", "DENY");
      h.set(
        "Referrer-Policy",
        ["/studio", "/index.html"].includes(new URL(req.url).pathname)
          ? "same-origin"
          : "no-referrer",
      );
      h.set(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=(), payment=()",
      );
      h.set("Strict-Transport-Security", "max-age=31536000");
      if (/^\/(api|auth)\//.test(new URL(req.url).pathname))
        h.set("Cache-Control", "private, no-store");
      return new Response(result.body, { headers: h, status: result.status });
    } catch {
      return Response.json(
        { error: "Service unavailable. Check database configuration." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  },
};
async function route(req, env) {
  const url = new URL(req.url);
  if (!env.APP_ORIGIN && url.hostname.endsWith(".workers.dev"))
    env = { ...env, APP_ORIGIN: url.origin };
  if (url.protocol !== "https:" || url.origin !== env.APP_ORIGIN)
    return new Response("Configure APP_ORIGIN", { status: 503 });
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) {
    if (!["GET", "POST"].includes(req.method))
      return new Response(null, { status: 405 });
    if (req.method === "POST" && req.headers.get("Origin") !== url.origin)
      return new Response(null, { status: 403 });
    if (
      req.method === "GET" &&
      [
        "/api/generate",
        "/api/release",
        "/api/builder",
        "/auth/passkey",
        "/api/visit",
      ].includes(url.pathname)
    )
      return new Response(null, { status: 405 });
    if (
      req.method === "POST" &&
      ["/api/account", "/api/health", "/api/region"].includes(url.pathname)
    )
      return new Response(null, { status: 405 });
    if (
      url.pathname.startsWith("/auth/") &&
      !/^\/auth\/(?:(?:github|google)\/(?:start|callback)|passkey|logout)$/.test(
        url.pathname,
      )
    )
      return new Response(null, { status: 404 });
    if (
      /^\/auth\/(github|google)\/(start|callback)$/.test(url.pathname) &&
      !(await throttle(req, env, "oauth", 30))
    )
      return new Response(null, { status: 429 });
  }
  if (
    [
      "/api/release",
      "/api/projects",
      "/api/builderusage",
      "/api/builder",
    ].includes(url.pathname) &&
    req.headers.has("X-Saqven-Account")
  ) {
    const active = await session(req, env);
    if (!active || active.id !== req.headers.get("X-Saqven-Account"))
      return Response.json(
        { error: "Your sign-in changed. Export your local draft and reload." },
        { status: 409 },
      );
  }
  if (url.pathname === "/api/health") {
    const report = (database) =>
      Response.json(
        {
          ok: database === "ready",
          database,
          version: "19.1.0",
          patch: "studio-19.1",
          ai: !!env.AI && env.ENABLE_AI === "yes",
          google: !!(
            env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim()
          ),
        },
        {
          status: database === "ready" ? 200 : 503,
          headers: { "Cache-Control": "no-store" },
        },
      );
    if (!env.DB?.prepare) return report("missing_binding");
    try {
      const row = await env.DB.prepare(
        "SELECT COUNT(*) AS total FROM sqlite_master WHERE type='table' AND name IN ('accounts','sessions','usage','visits','sales','subscriptions','releases','passkeys','challenges','throttles','projects','project_history','controls','operations','migrations','admin_sessions')",
      ).first();
      if (row?.total !== 16) return report("missing_tables");
      const migration = await env.DB.prepare(
        "SELECT version FROM migrations WHERE version=1901",
      ).first();
      await env.DB.prepare(
        "SELECT owner,document,updated,revision,deleted FROM projects LIMIT 0",
      ).all();
      return report(migration ? "ready" : "missing_migration");
    } catch {
      return report("query_failed");
    }
  }
  if (url.pathname === "/auth/passkey") return passkeys(req, env);
  if (url.pathname === "/api/region")
    return Response.json(
      { country: req.cf?.country || null },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  if (url.pathname === "/api/release") return release(req, env);
  if (url.pathname.startsWith("/api/billing/"))
    return Response.json({ error: "Billing is paused" }, { status: 503 });
  if (
    ["/api/builder", "/api/projects", "/api/builderusage"].includes(
      url.pathname,
    )
  )
    return builderAPI(req, env);
  if (/^\/api\/payment\/(order|verify|webhook)$/.test(url.pathname))
    return Response.json(
      {
        error: "payment_not_configured",
        message:
          "Configure a server-side payment provider before accepting store payments.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  if (url.pathname.startsWith("/api/admin") || url.pathname === "/api/visit")
    return metrics(req, env);
  if (url.pathname.startsWith("/auth/") || url.pathname === "/api/account")
    return auth(req, env);
  if (req.method === "GET") {
    if (url.pathname === "/") url.pathname = "/landing.html";
    else if (url.pathname === "/studio") url.pathname = "/index.html";
    else if (url.pathname === "/builder") url.pathname = "/builder.html";
    else if (url.pathname === "/meow") url.pathname = "/admin.html";
    if (url.pathname === "/welcome.html") url.pathname = "/landing.html";
    if (
      !/^\/[a-z]+\.(html|js|jpg|webp|css)$/.test(url.pathname) &&
      !url.pathname.startsWith("/assets/")
    )
      return new Response("Not found", { status: 404 });
    const r = await env.ASSETS.fetch(new Request(url));
    const h = new Headers(r.headers);
    h.set("Cache-Control", "no-cache");
    h.set("X-Frame-Options", "DENY");
    h.set("Referrer-Policy", "no-referrer");
    h.set("X-Content-Type-Options", "nosniff");
    const classic = url.pathname === "/index.html";
    const nonce = classic ? crypto.randomUUID().replaceAll("-", "") : "";
    const scripts = classic
      ? "'self' 'nonce-" + nonce + "'"
      : url.pathname === "/builder.html"
        ? "'self' 'sha256-" + (await previewHash()) + "'"
        : "'self'";
    h.set(
      "Content-Security-Policy",
      "default-src 'self'; form-action 'self'; frame-src 'self' about:; script-src " +
        scripts +
        "; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://upload.wikimedia.org; connect-src 'self' data: https://commons.wikimedia.org https://upload.wikimedia.org; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
    );
    if (url.pathname === "/admin.html") {
      h.set("Cache-Control", "private, no-store");
      h.set(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
      );
    }
    if (classic && r.status === 200) {
      const html = (await r.text()).replace(
        '<script src="app.js">',
        '<script nonce="' + nonce + '" src="app.js">',
      );
      for (const key of [
        "Content-Length",
        "Content-Encoding",
        "ETag",
        "Last-Modified",
      ])
        h.delete(key);
      h.set("Cache-Control", "private, no-store");
      return new Response(html, { headers: h });
    }
    return new Response(r.body, { headers: h, status: r.status });
  }
  if (
    url.pathname !== "/api/generate" ||
    req.method !== "POST" ||
    req.headers.get("Origin") !== url.origin ||
    req.headers.get("Content-Type") !== "application/json"
  )
    return new Response("", { status: 403 });
  if (!env.AI || env.ENABLE_AI !== "yes" || !(await gate(env, "ai")))
    return new Response("", { status: 503 });
  if (
    !req.headers.has("content-length") ||
    +req.headers.get("content-length") > 50000
  )
    return new Response("", { status: 413 });
  let phase = "database";
  try {
    const user = await session(req, env);
    if (!user) return new Response("", { status: 401 });
    const blocked = await admission(env, user.id);
    if (blocked) return Response.json({ code: blocked }, { status: 429 });
    const take = async () => !(await admission(env, user.id));
    phase = "provider";
    const input = await req.json();
    let timeout;
    const data = await Promise.race([
      reliable(input, env, req.signal, take),
      new Promise(
        (_, reject) =>
          (timeout = setTimeout(() => reject(Error("timeout")), 39000)),
      ),
    ]).finally(() => clearTimeout(timeout));
    await record(env, "classic.ok", user.id, data.tokens);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const code = phase === "database" ? "database" : diagnose(err);
    return Response.json({ code }, { status: 502 });
  }
}
function diagnose(error) {
  const m = String(error?.status || "") + " " + String(error?.message || "");
  if (/MODEL_FORMAT/.test(m)) return "format";
  if (/429|quota|rate limit|neurons/i.test(m)) return "quota";
  if (/401|403|unauthorized|permission/i.test(m)) return "permission";
  if (/404|model.*(unavailable|not found|deprecated)/i.test(m)) return "model";
  if (/timeout|timed out/i.test(m)) return "timeout";
  return "provider";
}
export async function reliable(input, env, signal, take) {
  const start = Date.now();
  try {
    return await generate(input, env, signal);
  } catch (err) {
    const code = diagnose(err);
    console.warn("SAQVEN generation", code);
    if (
      signal.aborted ||
      Date.now() - start > 23000 ||
      !(
        code === "format" ||
        /50[0234]|temporar|overload|network/i.test(
          String(err.status || "") + " " + err.message,
        )
      ) ||
      !(await take())
    )
      throw err;
    await new Promise((resolve) => setTimeout(resolve, 450));
    if (signal.aborted) throw err;
    return { ...(await generate(input, env, signal)), retried: true };
  }
}
