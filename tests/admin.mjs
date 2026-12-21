import assert from "node:assert/strict";
import { database } from "../sqlite.mjs";
import worker from "../worker.mjs";
const origin = "https://saqven.test",
  DB = database(":memory:"),
  env = { APP_ORIGIN: origin, DB };
const call = (path, session = "", input, from = origin) => {
  const body = JSON.stringify(input);
  return worker.fetch(
    new Request(origin + "/api/admin" + path, {
      method: body ? "POST" : "GET",
      body,
      headers: {
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body || "")),
        origin: from,
        cookie: session,
      },
    }),
    env,
  );
};
const pair = {
  username: "O’Neil's office",
  password: crypto.randomUUID() + " ? & \" '",
};
const attempt = () => call("/login", "", pair);
assert.equal((await attempt()).status, 503);
env.ADMIN_LOGIN_USR = pair.username;
env.ADMIN_LOGIN_PS = "short";
assert.equal((await attempt()).status, 503);
env.ADMIN_LOGIN_PS = pair.password;
assert.equal(
  (await call("/login", "", pair, "https://different.test")).status,
  403,
);
assert.equal((await call("/login")).status, 405);
const bad = await call("/login", "", { ...pair, password: "wrong" });
const bad2 = await call("/login", "", { ...pair, username: "another" });
assert.equal(bad.status, 401);
assert.equal(bad2.status, 401);
assert.deepEqual(await bad.json(), await bad2.json());
assert.equal(bad.headers.has("set-cookie"), false);
assert.equal(
  (await call("/login", "", { ...pair, username: [pair.username] })).status,
  401,
);
const result = await attempt();
assert.equal(result.status, 200);
const cookie = result.headers.get("set-cookie");
for (const item of [
  "__Host-sq_admin=",
  "Secure",
  "HttpOnly",
  "SameSite=Strict",
  "Max-Age=900",
  "Path=/",
])
  assert.ok(cookie.includes(item));
const first = cookie.split(";")[0];
assert.equal((await call("", first)).status, 200);
assert.equal((await call("", first + "0")).status, 403);
assert.equal(
  (
    await call(
      "/control",
      first,
      { feature: "ai", paused: true },
      "https://different.test",
    )
  ).status,
  403,
);
const stored = DB.prepare("SELECT * FROM admin_sessions").first();
assert.ok(!first.includes(stored.digest));
assert.ok(!JSON.stringify(stored).includes(pair.password));
env.ADMIN_LOGIN_PS = crypto.randomUUID();
assert.equal((await call("", first)).status, 403);
env.ADMIN_LOGIN_PS = pair.password;
const second = (await call("/login", first, pair)).headers
  .get("set-cookie")
  .split(";")[0];
assert.notEqual(second, first);
assert.equal((await call("", first)).status, 403);
assert.equal((await attempt()).status, 429);
assert.equal((await call("/logout", second, {})).status, 200);
assert.equal((await call("", second)).status, 403);
assert.equal(DB.prepare("SELECT COUNT(*) n FROM admin_sessions").first().n, 0);
DB.prepare("DELETE FROM throttles").run();
const third = (await attempt()).headers.get("set-cookie").split(";")[0];
DB.prepare("UPDATE admin_sessions SET expires=0").run();
assert.equal((await call("", third)).status, 403);
await worker.scheduled({}, env);
assert.equal(DB.prepare("SELECT COUNT(*) n FROM admin_sessions").first().n, 0);
console.log(
  "Admin secret configuration, equality, session rotation, expiry, logout and throttling passed",
);
