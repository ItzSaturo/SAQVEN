import { session } from "./auth.mjs";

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
      id = crypto.randomUUID();
      put(key, id, 2592000);
    }
    let day = new Date().toISOString().slice(0, 10);
    await env.DB.prepare(
      "INSERT INTO visits(browser,first_day,last_day) VALUES(?,?,?) ON CONFLICT(browser) DO UPDATE SET views=views+1,last_day=excluded.last_day",
    )
      .bind(id, day, day)
      .run();
    return reply({ tracked: true });
  }
  if (path !== "/api/admin" || req.method !== "GET") return reply({}, 403);
  {
    const user = await session(req, env);
    if (!user || !env.ADMIN_ACCOUNT_ID || user.id !== env.ADMIN_ACCOUNT_ID)
      return reply({ local: false }, 403);
  }
  const counts = await env.DB.prepare(
    `SELECT COUNT(*) AS browsers,COALESCE(SUM(views),0) AS views, COUNT(CASE WHEN last_day=? THEN 1 END) AS today,
(SELECT COUNT(*) FROM accounts) AS accounts,(SELECT COUNT(DISTINCT buyer) FROM sales) AS buyers,(SELECT COALESCE(SUM(net_paise),0) FROM sales) AS revenue,(SELECT COALESCE(SUM(count),0) FROM usage) AS attempts FROM visits`,
  )
    .bind(new Date().toISOString().slice(0, 10))
    .first();
  return reply({counts});
}
