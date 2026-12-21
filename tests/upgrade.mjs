import { configure, stage, repo } from "../upgrade.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const old = JSON.parse(readFileSync("wrangler.jsonc"));
old.d1_databases[0].database_id = "00000000-0000-0000-0000-000000000000";
old.vars.DAILY_AI_LIMIT = "0";
const db = { name: "saqven-test", uuid: crypto.randomUUID() };
const made = configure(old, db);
assert.equal(made.vars.DAILY_AI_LIMIT, "0");
assert.throws(() => configure({ ...old, name: "other" }, db));
assert.throws(() => configure(made, { ...db, uuid: crypto.randomUUID() }));
assert.throws(() =>
  configure({ ...old, vars: { CLIENT_SECRET: "fixture" } }, db),
);
assert.throws(()=>configure({...old,vars:{ADMIN_LOGIN_PS:"fixture"}},db));
const base = mkdtempSync(join(tmpdir(), "saqven test "));
try {
  const dir = join(base, "checkout");
  mkdirSync(dir);
  const git = (...args) =>
    execFileSync("git", args, { cwd: dir, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main", base);
  writeFileSync(join(base, "private.txt"), "not part of the project");
  assert.throws(() => stage(dir, db));
  git("init", "-q", "-b", "main");
  git("remote", "add", "origin", repo);
  writeFileSync(join(dir, "wrangler.jsonc"), JSON.stringify(old));
  git("add", "wrangler.jsonc");
  git(
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "user.name=Test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "Fixture",
  );
  stage(dir, db);
  const staged = git("diff", "--cached", "--name-only").split("\n");
  assert.ok(
    staged.includes("worker.mjs") &&
      staged.includes("schema.sql") &&
      staged.includes(".env.example"),
  );
  assert.ok(
    !staged.includes("accounts.sqlite") && !staged.includes("private.txt"),
  );
  assert.equal(
    JSON.parse(git("show", ":wrangler.jsonc")).d1_databases[0].database_id,
    db.uuid,
  );
  assert.equal(git("-C", base, "diff", "--cached", "--name-only"), "");
  console.log("V19 isolated Git staging and database identity checks passed");
} finally {
  rmSync(base, { recursive: true, force: true });
}
