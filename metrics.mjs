import { adminSession, adminAuth } from "./admin-auth.mjs";
import { gate, event, query, throttle, limit } from "./guards.mjs";

export async function metrics(req, env) {
  const url = new URL(req.url),
    local = url.origin === "http://127.0.0.1:4173" && env.LOCAL_ONLY === true;
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Frame-Options": "DENY",
  });
  const reply = (data, status = 200) =>
    Response.json(data, { status, headers });
  const read = (k) =>
    (req.headers.get("Cookie") || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(k + "="))
      ?.slice(k.length + 1);
  const put = (k, v, ttl) =>
    headers.append(
      "Set-Cookie",
      k +
        "=" +
        v +
        "; Path=/; SameSite=Strict; HttpOnly; Max-Age=" +
        ttl +
        (local ? "" : "; Secure"),
    );
  if (
    req.method !== "GET" &&
    (req.method !== "POST" || req.headers.get("origin") !== url.origin)
  )
    return reply({}, 403);
  const path = url.pathname;
  if (path === "/api/visit" && req.method === "POST") {
    if (req.headers.get("DNT") === "1") return reply({ tracked: false });
    const key = local ? "sv_browser" : "__Host-sv_browser";
    let id = read(key);
    if (!/^[a-f0-9-]{36}$/.test(id || "")) {
      if (!(await throttle(req, env, "new-visitor", 60)))
        return reply({ tracked: false }, 429);
      id = crypto.randomUUID();
      put(key, id, 2592000);
    }
    if (!(await throttle(req, env, "visits", 60)))
      return reply({ tracked: false }, 429);
    let day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      "INSERT INTO visits(browser,first_day,last_day) VALUES(?,?,?) ON CONFLICT(browser) DO UPDATE SET views=views+1,last_day=excluded.last_day",
    )
      .bind(id, day, day)
      .run();
    return reply({ tracked: true });
  }
  if (path === "/api/admin/login" || path === "/api/admin/logout")
    return adminAuth(req, env);
  const user = await adminSession(req, env);
  if (!user) return reply({ error: "Admin sign-in required." }, 403);
  if (path === "/api/admin/control" && req.method === "POST") {
    if (
      !req.headers.get("content-type")?.startsWith("application/json") ||
      !(
        Number(req.headers.get("content-length")) > 0 &&
        Number(req.headers.get("content-length")) <= 512
      )
    )
      return reply({}, 400);
    if (!(await throttle(req, env, "admin", 10, 60, user.id)))
      return reply({}, 429);
    const { feature, paused } = (await req.json().catch(() => ({}))) || {};
    if (!["ai", "publishing"].includes(feature) || typeof paused !== "boolean")
      return reply({}, 400);
    await env.DB.batch([
      query(
        env,
        "INSERT INTO controls VALUES(?,?) ON CONFLICT(feature) DO UPDATE SET paused=excluded.paused",
        feature,
        Number(paused),
      ),
      event(
        env,
        "admin." + feature + (paused ? ".paused" : ".resumed"),
        user.id,
      ),
    ]);
    return reply({ ok: true });
  }
  if (path !== "/api/admin" || req.method !== "GET") return reply({}, 403);
  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS browsers,COALESCE(SUM(views),0) AS views, COUNT(CASE WHEN last_day=? THEN 1 END) AS today,
(SELECT COUNT(*) FROM accounts) AS accounts,(SELECT COUNT(DISTINCT buyer) FROM sales) AS buyers,(SELECT COALESCE(SUM(net_paise),0) FROM sales) AS revenue,(SELECT COALESCE(SUM(count),0) FROM usage) AS attempts,(SELECT COUNT(*) FROM projects WHERE deleted=0) AS projects,(SELECT COUNT(*) FROM releases WHERE phase='submitted') AS releases FROM visits`,
  )
    .bind(new Date().toISOString().slice(0, 10))
    .first();
  const today = new Date().toISOString().slice(0, 10);
  const daily = await query(
    env,
    "SELECT COALESCE(SUM(count),0) AS used,COUNT(DISTINCT account) AS creators FROM usage WHERE day=?",
    today,
  ).first();
  const totals = await query(
    env,
    "SELECT COUNT(CASE WHEN event='ai.ok' THEN 1 END) AS completed, COUNT(CASE WHEN event='ai.failed' THEN 1 END) AS failed, COALESCE(SUM(units),0) AS tokens FROM operations WHERE created>=?",
    Date.parse(today),
  ).first();
  const storage = await query(
    env,
    "SELECT COALESCE(SUM(length(CAST(document AS BLOB))),0) AS bytes FROM projects",
  ).first();
  const log = await query(
    env,
    "SELECT event,created FROM operations ORDER BY id DESC LIMIT 20",
  ).all();
  return reply({
    expires: user.expires,
    counts: {
      ...counts,
      ...daily,
      ...totals,
      ...storage,
      cap: limit(env.DAILY_AI_LIMIT, 20, 500),
    },
    log: log.results,
    paused: {
      ai: !(await gate(env, "ai")),
      publishing: !(await gate(env, "publishing")),
    },
  });
}
