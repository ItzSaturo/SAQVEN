// Existing SAQVEN Worker only. Run from the extracted package, never the profile repository.
import { spawnSync } from "node:child_process";
import {
  readFileSync,
  writeFileSync,
  realpathSync,
  lstatSync,
  mkdirSync,
  existsSync,
  copyFileSync,
  statSync,
  mkdtempSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
const root = dirname(fileURLToPath(import.meta.url));
export const repo = "https://github.com/ItzSaturo/SAQVEN.git";
const cfg = "wrangler.jsonc";
const read = (p) => JSON.parse(readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
const check = (v, msg) => {
  if (!v) throw Error(msg);
};
function run(cmd, args, cwd, capture = false) {
  const result = spawnSync(cmd, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" },
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
    maxBuffer: 16 * 1024 * 1024,
  });
  check(
    result.status === 0,
    "Stopped during " +
      args.slice(0, 2).join(" ") +
      ". Resolve the error above before retrying.",
  );
  return result.stdout?.trim() || "";
}
function cleanEnv() {
  check(
    !Object.keys(process.env).some((k) =>
      /^GIT_(DIR|WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|CONFIG_COUNT)$/i.test(
        k,
      ),
    ),
    "Unset custom Git directory and index variables.",
  );
}
const git = (cwd, ...args) => run("git", args, cwd, true);
function verify(dir) {
  cleanEnv();
  check(
    lstatSync(join(dir, ".git")).isDirectory() &&
      realpathSync(dir) ===
        realpathSync(git(dir, "rev-parse", "--show-toplevel")),
    "Not a standalone checkout.",
  );
  check(
    git(dir, "remote", "get-url", "origin") === repo &&
      git(dir, "remote", "get-url", "--push", "origin") === repo &&
      git(dir, "branch", "--show-current") === "main",
    "Unexpected GitHub remote or branch.",
  );
}
function safe(base, path) {
  check(
    /^[a-zA-Z0-9_.-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(path) &&
      !path
        .split("/")
        .some((k) => [".", "..", ".git"].includes(k.toLowerCase())),
    "Bad manifest entry",
  );
  let part = base;
  for (const k of path.split("/")) {
    part = join(part, k);
    const info = lstatSync(part, { throwIfNoEntry: false });
    if (info)
      check(
        !info.isSymbolicLink() &&
          (part === join(base, path) ? info.isFile() : info.isDirectory()),
        "Unexpected file type for " + path,
      );
  }
  return part;
}
export function configure(old, db) {
  const base = read(join(root, cfg));
  check(
    old.name === base.name &&
      old.main === "worker.mjs" &&
      old.d1_databases?.length === 1 &&
      old.d1_databases[0].binding === "DB",
    "Expected saqven-online with a single DB binding. See README for custom configurations.",
  );
  const before = old.d1_databases[0];
  check(
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(db?.uuid) &&
      db.uuid !== base.d1_databases[0].database_id &&
      /^[a-zA-Z0-9_][a-zA-Z0-9_-]*$/.test(db.name),
    "Select an existing database by its full UUID.",
  );
  check(
    !before.database_id ||
      before.database_id === base.d1_databases[0].database_id ||
      before.database_id === db.uuid,
    "GitHub and selected D1 IDs differ. Check the live binding.",
  );
  check(
    !Object.keys(old.vars || {}).some((k) =>
      /secret|password|ADMIN_LOGIN_|token|private|api_key/i.test(k),
    ),
    "Move credentials out of Wrangler vars and rotate exposed values first.",
  );
  check(
    !old.env &&
      !old.build &&
      !old.containers &&
      (!old.assets?.binding || old.assets.binding === "ASSETS") &&
      !old.no_bundle,
    "Custom Worker settings require manual review.",
  );
  const vars = { ...base.vars, ...old.vars };
  if (!vars.APP_ORIGIN)
    vars.APP_ORIGIN =
      process.env.SAQVEN_ORIGIN ||
      "https://saqven-online.itspyschopath.workers.dev";
  check(
    new URL(vars.APP_ORIGIN).origin === vars.APP_ORIGIN &&
      vars.APP_ORIGIN.startsWith("https://"),
    "Set a canonical HTTPS APP_ORIGIN without a trailing slash.",
  );
  return {
    ...old,
    ...base,
    vars,
    triggers: {
      ...old.triggers,
      crons: [
        ...new Set([...(old.triggers?.crons || []), ...base.triggers.crons]),
      ],
    },
    d1_databases: [{ ...before, database_name: db.name, database_id: db.uuid }],
  };
}
export function stage(dir, db) {
  verify(dir);
  check(!git(dir, "status", "--porcelain"), "Checkout must be clean.");
  const paths = read(join(root, "release-files.json"));
  const tracked = git(dir, "ls-files", "-z").split("\0").filter(Boolean);
  for (const path of tracked) {
    if (/^dist\//i.test(path))
      check(
        paths.includes(path),
        "Unexpected existing static asset " + path + ". Review it manually.",
      );
    check(
      !/(^|\/)(\.env($|\.(?!example$))|\.dev\.vars|\.npmrc|wrangler\.toml|wrangler\.json$)|\.(sqlite|pem|key|db)$/i.test(
        path,
      ),
      "Review existing tracked file " + path + " before continuing.",
    );
  }
  const data = configure(read(safe(dir, cfg)), db);
  for (const path of paths) {
    const from = safe(root, path),
      to = safe(dir, path);
    mkdirSync(dirname(to), { recursive: true });
    if (path === cfg) writeFileSync(to, JSON.stringify(data, null, 2) + "\n");
    else copyFileSync(from, to);
  }
  run("git", ["add", "--", ...paths], dir);
  const staged = git(dir, "diff", "--cached", "--name-only", "-z")
    .split("\0")
    .filter(Boolean);
  check(
    staged.length && staged.every((k) => paths.includes(k)),
    "No update or unexpected files staged.",
  );
  return data;
}
async function main() {
  check(
    Number(process.versions.node.split(".")[0]) >= 24,
    "Install Node.js 24 first.",
  );
  cleanEnv();
  const cli = join(root, "node_modules/wrangler/bin/wrangler.js");
  check(existsSync(cli), "Run npm ci --ignore-scripts first.");
  const wr = (args, capture = false) =>
    run(process.execPath, [cli, ...args], root, capture);
  const dir = mkdtempSync(join(root, "checkout-"));
  console.log("Using", dir);
  run("git", ["clone", "--single-branch", "--branch", "main", repo, dir], root);
  verify(dir);
  const list = JSON.parse(wr(["d1", "list", "--json"], true));
  check(list.length, "No D1 databases found. Check Cloudflare login.");
  console.table(list.map(({ name, uuid }) => ({ name, uuid })));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async (q) => (await rl.question(q + " ")).trim();
  try {
    const uuid = await ask(
      "Enter the UUID matching the live saqven-online Worker DB binding, or press Enter to stop.",
    );
    const db = list.find((d) => d.uuid === uuid);
    check(db, "No matching database.");
    const config = stage(dir, db);
    const tree = git(dir, "write-tree");
    console.log(
      "Target",
      config.name,
      config.vars.APP_ORIGIN,
      db.name,
      db.uuid,
    );
    run("git", ["diff", "--cached", "--stat"], dir);
    const conf = ["--config", join(dir, cfg)];
    wr(["deploy", "--dry-run", ...conf]);
    const sql = (command) =>
      JSON.parse(
        wr(
          [
            "d1",
            "execute",
            "DB",
            "--remote",
            "--command",
            command,
            "--json",
            ...conf,
          ],
          true,
        ),
      )[0].results;
    const cols = sql(
      "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('accounts','sessions','projects','usage')",
    );
    check(
      ["accounts", "sessions", "usage"].every((name) =>
        cols.some((c) => c.name === name),
      ),
      "Not a recognized existing SAQVEN database. No migration attempted.",
    );
    sql(
      "SELECT a.id,a.provider,a.sub,a.name,s.hash,s.account,s.expires,u.day,u.account,u.count FROM accounts a,sessions s,usage u LIMIT 0",
    );
    if (cols.some((c) => c.name === "projects"))
      sql(
        "SELECT id,owner,name,document,updated,revision,deleted FROM projects LIMIT 0",
      );
    check(
      (await ask(
        "Check the Worker URL, account and database. Type MIGRATE to export a private backup and apply schema.sql.",
      )) === "MIGRATE",
      "Canceled before migration.",
    );
    const backups = join(root, "backups");
    mkdirSync(backups, { recursive: true, mode: 0o700 });
    check(!lstatSync(backups).isSymbolicLink(), "Unexpected backup directory.");
    const backup = join(backups, db.name + "-" + Date.now() + ".sql");
    wr(["d1", "export", "DB", "--remote", "--output", backup, ...conf]);
    check(statSync(backup).size > 0, "Empty database backup.");
    console.log("Private D1 backup", backup);
    wr([
      "d1",
      "execute",
      "DB",
      "--remote",
      "--file",
      join(root, "schema.sql"),
      "--yes",
      ...conf,
    ]);
    check(
      sql("SELECT version FROM migrations WHERE version=1901")[0]?.version === 1901,
      "Migration check failed.",
    );
    sql(
      "SELECT p.document,h.revision,c.paused,o.event,a.digest,a.expires FROM projects p,project_history h,controls c,operations o,admin_sessions a LIMIT 0",
    );
    console.log(
      "Migration verified. To inspect the staged content in another terminal run git -C " +
        JSON.stringify(dir).replaceAll("\\\\", "\\") +
        " diff --cached",
    );
    if (
      (await ask(
        "Type PUSH to commit and push main. A linked Cloudflare build may deploy immediately.",
      )) !== "PUSH"
    )
      return;
    verify(dir);
    check(
      tree === git(dir, "write-tree") && !git(dir, "diff", "--name-only"),
      "Checkout changed. Review it first.",
    );
    run(
      "git",
      [
        "commit",
        "-m",
        "SAQVEN V19.1 - separate administrator sign-in and D1 sessions",
      ],
      dir,
    );
    run("git", ["push", "-u", "origin", "main"], dir);
    if (
      (await ask(
        "If Cloudflare Git builds are enabled, press Enter. For direct deployment only, type DEPLOY.",
      )) === "DEPLOY"
    ) {
      verify(dir);
      check(
        !git(dir, "status", "--porcelain") &&
          git(dir, "rev-parse", "HEAD^{tree}") === tree,
        "Checkout changed before deployment.",
      );
      wr(["deploy", "--keep-vars", ...conf]);
    }
    console.log(
      "After deployment verify",
      config.vars.APP_ORIGIN + "/api/health",
      "and test sign-in and save.",
    );
  } finally {
    rl.close();
  }
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
