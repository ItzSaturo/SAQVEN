import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { cookie } from "./auth.mjs";
import { query, reply, throttle, event } from "./guards.mjs";

const ttl = 900;
const cookieName = (req) =>
  req.url.startsWith("https:") ? "__Host-sq_admin" : "sq_admin_local";
const header = (req, token, age) =>
  cookieName(req) +
  "=" +
  token +
  "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
  age +
  (req.url.startsWith("https:") ? "; Secure" : "");
const secretPair = (username, password) =>
  createHash("sha256")
    .update(JSON.stringify([username, password]))
    .digest();
const configured = (env) => {
  const { ADMIN_LOGIN_USR: u, ADMIN_LOGIN_PS: p } = env;
  return (
    typeof u === "string" &&
    u.length >= 1 &&
    u.length <= 128 &&
    u.trim() === u &&
    typeof p === "string" &&
    p.length <= 256 &&
    [...p.trim()].length >= 16
  );
};
// A random session never doubles as a Studio account token.
// Rotating either credential changes the lookup key for every existing cookie.
function sessionKey(env, token) {
  return createHmac(
    "sha256",
    secretPair(env.ADMIN_LOGIN_USR, env.ADMIN_LOGIN_PS),
  )
    .update("saqven-admin-v1:" + token)
    .digest("hex");
}
function tokenOf(req) {
  const token = cookie(req, cookieName(req));
  return /^[a-f0-9]{64}$/.test(token) ? token : "";
}
export async function adminSession(req, env) {
  const token = tokenOf(req);
  if (!token || !configured(env)) return null;
  const row = await query(
    env,
    "SELECT expires FROM admin_sessions WHERE digest=? AND expires>?",
    sessionKey(env, token),
    Date.now(),
  ).first();
  return row ? { id: "admin", expires: row.expires } : null;
}
export async function adminAuth(req, env) {
  const url = new URL(req.url);
  if (req.method !== "POST") return reply({}, 405);
  if (req.headers.get("origin") !== url.origin || url.origin !== env.APP_ORIGIN)
    return reply({}, 403);
  if (
    url.protocol !== "https:" &&
    !(
      env.LOCAL_ONLY === true &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    return reply({}, 403);
  const previous = tokenOf(req);
  if (url.pathname === "/api/admin/logout") {
    if (previous && configured(env))
      await query(
        env,
        "DELETE FROM admin_sessions WHERE digest=?",
        sessionKey(env, previous),
      ).run();
    const response = reply({ ok: true });
    response.headers.set("Set-Cookie", header(req, "", 0));
    return response;
  }
  if (url.pathname !== "/api/admin/login") return reply({}, 404);
  if (!configured(env))
    return reply(
      { error: "Admin sign-in is unavailable. Check the two Worker secrets." },
      503,
    );
  if (
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    return reply({}, 415);
  const length = Number(req.headers.get("content-length"));
  if (!Number.isInteger(length) || length <= 0 || length > 2048)
    return reply({}, 413);
  if (!(await throttle(req, env, "admin-login", 5, 300)))
    return reply(
      { error: "Too many attempts. Wait five minutes before trying again." },
      429,
    );
  const fields = await req.json().catch(() => null);
  const valid =
    typeof fields?.username === "string" &&
    typeof fields?.password === "string" &&
    fields.username.length <= 128 &&
    fields.password.length <= 256;
  if (
    !valid ||
    !timingSafeEqual(
      secretPair(fields.username, fields.password),
      secretPair(env.ADMIN_LOGIN_USR, env.ADMIN_LOGIN_PS),
    )
  ) {
    return reply({ error: "Incorrect username or password." }, 401);
  }
  const token = randomBytes(32).toString("hex");
  const expires = Date.now() + ttl * 1000;
  const writes = [];
  if (previous)
    writes.push(
      query(
        env,
        "DELETE FROM admin_sessions WHERE digest=?",
        sessionKey(env, previous),
      ),
    );
  writes.push(
    query(
      env,
      "INSERT INTO admin_sessions(digest,expires) VALUES(?,?)",
      sessionKey(env, token),
      expires,
    ),
    event(env, "admin.login", "admin"),
  );
  await env.DB.batch(writes);
  const response = reply({ ok: true });
  response.headers.set("Set-Cookie", header(req, token, ttl));
  return response;
}
