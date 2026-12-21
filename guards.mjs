import { hash, session, cookie, key } from "./auth.mjs";
export const query = (env, sql, ...params) =>
  env.DB.prepare(sql).bind(...params);
export const reply = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export function limit(value, fallback, upper) {
  const n = Number(value ?? fallback);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, upper) : 0;
}
export async function gate(env, name) {
  return !(
    await query(
      env,
      "SELECT paused FROM controls WHERE feature=?",
      name,
    ).first()
  )?.paused;
}
export async function throttle(
  req,
  env,
  scope,
  count,
  seconds = 60,
  identifier = "",
) {
  const window = Math.floor(Date.now() / (seconds * 1000));
  const scopeID = identifier || req.headers.get("CF-Connecting-IP") || "dev";
  const bucket = await hash(JSON.stringify([scope, scopeID, window]));
  return !!(await query(
    env,
    "INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<? RETURNING count",
    bucket,
    (window + 2) * seconds * 1000,
    count,
  ).first());
}
export function event(env, type, actor = null, units = 0) {
  return query(
    env,
    "INSERT INTO operations(event,actor,created,units) VALUES(?,?,?,?)",
    type,
    actor,
    Date.now(),
    Number.isSafeInteger(units) ? units : 0,
  );
}
export async function record(env, ...args) {
  try {
    await event(env, ...args).run();
  } catch {
    console.warn("Event unavailable");
  }
}
export async function owner(req, env) {
  const user = await session(req, env);
  if (!env.ADMIN_ACCOUNT_ID || user?.id !== env.ADMIN_ACCOUNT_ID) return null;
  const sid = await hash(cookie(req, key(req, "sid")));
  const active = await query(
    env,
    "SELECT expires FROM sessions WHERE hash=? AND account=?",
    sid,
    user.id,
  ).first();
  if (!active || active.expires < Date.now() + 604800000 - 900000) return null;
  return user;
}
// One conditional write, so competing requests cannot both take the last slot.
// Sum of today's account totals becomes the shared counter in V19.
export async function admission(env, account) {
  const day = new Date().toISOString().slice(0, 10);
  const per = limit(env.DAILY_USER_LIMIT, 5, 100),
    shared = limit(env.DAILY_AI_LIMIT, 20, 500);
  if (!per) return "account";
  if (!shared) return "platform";
  const row = await query(
    env,
    "INSERT INTO usage(day,account,count) SELECT ?,?,1 WHERE COALESCE((SELECT SUM(count) FROM usage WHERE day=?),0)<? ON CONFLICT(day,account) DO UPDATE SET count=count+1 WHERE count<? RETURNING count",
    day,
    account,
    day,
    shared,
    per,
  ).first();
  if (row) return null;
  const personal = await query(
    env,
    "SELECT count FROM usage WHERE day=? AND account=?",
    day,
    account,
  ).first();
  return personal?.count >= per ? "account" : "platform";
}
