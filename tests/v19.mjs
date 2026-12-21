import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { database } from "../sqlite.mjs";
import { issue } from "../auth.mjs";
import { admission } from "../guards.mjs";
import {
  localPlan,
  previewCode,
  html,
  normalize,
  audit,
} from "../dist/engine.js";
import worker from "../worker.mjs";
import { createHash } from "node:crypto";
const origin = "https://saqven.test",
  DB = database(":memory:");
const env = {
  DB,
  APP_ORIGIN: origin,
  DAILY_AI_LIMIT: "3",
  DAILY_USER_LIMIT: "2",
  ENABLE_AI: "yes",
  AI: {
    run: async () => ({
      response: localPlan("Demo", 2),
      usage: { total_tokens: 125 },
    }),
  },
  ASSETS: {
    fetch: async (req) =>
      new Response(readFileSync("dist" + new URL(req.url).pathname)),
  },
};
const alice = crypto.randomUUID(),
  bob = crypto.randomUUID(),
  id = crypto.randomUUID();
async function login(user) {
  DB.prepare("INSERT INTO accounts VALUES (?, 'passkey', ?, 'Creator')")
    .bind(user, user)
    .run();
  const headers = new Headers();
  await issue(new Request(origin), env, user, headers);
  return headers.get("set-cookie").split(";")[0];
}
const A = await login(alice),
  B = await login(bob);
env.ADMIN_ACCOUNT_ID = alice;
env.ADMIN_LOGIN_USR = "TestOwner";
env.ADMIN_LOGIN_PS = crypto.randomUUID();
const call = (path, cookie = "", data, from = origin) => {
  const body = JSON.stringify(data);
  return worker.fetch(
    new Request(origin + path, {
      method: body ? "POST" : "GET",
      body,
      headers: {
        origin: from,
        cookie,
        "content-type": "application/json",
        "content-length": String(body?.length || 0),
      },
    }),
    env,
  );
};
assert.equal(
  (
    await worker.fetch(
      new Request(origin + "/api/projects", {
        headers: { "X-Saqven-Account": alice, cookie: B },
      }),
      env,
    )
  ).status,
  409,
);
const project = localPlan("Gallery", 4);
const save = (revision, who = A) =>
  call("/api/projects", who, { id, revision, site: project });
assert.equal((await save(0)).status, 200);
for (let i = 1; i <= 7; i++) {
  project.name = "Version " + (i + 1);
  assert.equal((await save(i)).status, 200);
}
assert.equal((await save(7)).status, 409);
assert.equal((await save(8, B)).status, 409);
const read = "/api/projects?id=" + id;
for (const suffix of ["", "&history=1", "&version=7"])
  assert.equal((await call(read + suffix, B)).status, 404);
assert.equal(
  (await (await call(read + "&history=1", A)).json()).history.length,
  5,
);
assert.equal(
  (await (await call(read + "&version=7", A)).json()).site.name,
  "Version 7",
);
assert.equal(
  (await call("/api/projects", B, { id, revision: 8, action: "delete" }))
    .status,
  409,
);
assert.equal(
  (
    await call(
      "/api/projects",
      A,
      { id, revision: 8, action: "delete" },
      "https://outside.test",
    )
  ).status,
  403,
);
assert.equal(
  (await call("/api/projects", A, { id, revision: 8, action: "delete" }))
    .status,
  200,
);
assert.equal((await call(read, A)).status, 404);
assert.equal(
  (await call("/api/projects", A, { id, revision: 9, action: "restore" }))
    .status,
  200,
);
assert.equal((await (await call(read, A)).json()).site.name, "Version 8");
const plan = { prompt: "Demo", task: "plan", count: 2 };
assert.equal((await call("/api/builder", A, plan)).status, 200);
assert.equal((await call("/api/admin", B)).status, 403);
assert.equal((await call("/api/admin", A)).status, 403);
const auth = await call("/api/admin/login", "", {
  username: env.ADMIN_LOGIN_USR,
  password: env.ADMIN_LOGIN_PS,
});
assert.equal(auth.status, 200);
const admin = auth.headers.get("set-cookie").split(";")[0];
const pause = { feature: "ai", paused: true };
assert.equal((await call("/api/admin/control", B, pause)).status, 403);
assert.equal((await call("/api/admin/control", admin, pause)).status, 200);
assert.equal((await call("/api/builder", A, plan)).status, 503);
assert.equal(
  (await call("/api/admin/control", admin, { ...pause, paused: false })).status,
  200,
);
assert.equal(await admission(env, alice), null);
assert.equal(await admission(env, alice), "account");
assert.equal(await admission(env, bob), null);
assert.equal(await admission(env, bob), "platform");
assert.equal((await (await call("/api/builderusage", B)).json()).personal, 1);
assert.equal((await call("/api/billing/order", A, {})).status, 503);
assert.equal(
  (await call("/api/builder", A, plan, "https://outside.test")).status,
  403,
);
for (const path of [
  "/api/projects",
  "/api/admin",
  "/api/account",
  "/api/builderusage",
  "/api/health",
]) {
  const r = await call(path, path === "/api/admin" ? admin : A);
  assert.equal(r.status, 200);
  assert.match(r.headers.get("cache-control"), /no-store/);
}
for (const path of ["/", "/meow", "/builder", "/studio"]) {
  const r = await call(path);
  assert.equal(r.status, 200);
  const c = r.headers.get("Content-Security-Policy");
  assert.match(c, /frame-ancestors 'none'/);
  assert.doesNotMatch(c, /script-src [^;]*unsafe-inline/);
  if (path === "/studio") {
    const nonce = c.match(/nonce-([0-9a-f]+)/)[1];
    assert.ok((await r.text()).includes('nonce="' + nonce + '"'));
    assert.ok(
      !(await call(path)).headers
        .get("Content-Security-Policy")
        .includes(nonce),
    );
  }
  if (path === "/builder")
    assert.ok(
      c.includes(createHash("sha256").update(previewCode).digest("base64")),
    );
}
assert.ok(html(project, project.pages[0], true).includes(previewCode));
project.theme.bg = project.theme.fg;
assert.ok(audit(project).some((x) => x.includes("contrast")));
assert.throws(() => normalize({ pages: [] }));
DB.prepare("UPDATE sessions SET expires=expires-1000000 WHERE account=?")
  .bind(alice)
  .run();
assert.equal((await call("/api/admin", A)).status, 403);
const oldID = crypto.randomUUID();
DB.prepare("INSERT INTO projects VALUES(?,?,?,?,?,?,1)")
  .bind(oldID, bob, "Expired", "{}", 1, Date.now() - 31 * 86400000)
  .run();
DB.prepare("INSERT INTO project_history VALUES(?,?,?,?,?,?)")
  .bind(bob, oldID, 1, "Expired", "{}", 0)
  .run();
await worker.scheduled({}, env);
assert.equal(
  DB.prepare("SELECT count(*) n FROM project_history WHERE project=?")
    .bind(oldID)
    .first().n,
  0,
);
assert.equal(
  DB.prepare("SELECT count(*) n FROM projects WHERE id=?").bind(oldID).first()
    .n,
  0,
);
assert.equal((await call(read, A)).status, 200);
console.log(
  "V19 owner and session checks, scoped revisions, trash, quotas, CSP, pause, retention passed",
);
