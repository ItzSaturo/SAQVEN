import { normalize } from "./dist/engine.js";
import { query, reply, throttle } from "./guards.mjs";
const goodId = (v) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(v);
const failure = () => reply({ error: "Project not found" }, 404);
const conflict = () =>
  reply(
    {
      error:
        "Save conflict or project limit. Keep a local backup, then open the latest version.",
    },
    409,
  );
export async function projects(req, env, owner, input) {
  const params = new URL(req.url).searchParams;
  const sql = (statement, ...vals) => query(env, statement, ...vals);
  const now = Date.now();
  if (req.method === "GET") {
    const id = params.get("id");
    if (id !== null) {
      if (!goodId(id)) return failure();
      const row = await sql(
        "SELECT id,name,revision,document,updated FROM projects WHERE owner=? AND id=? AND deleted=0",
        owner,
        id,
      ).first();
      if (!row) return failure();
      if (params.has("history")) {
        const data = await sql(
          "SELECT revision,name,updated FROM project_history WHERE owner=? AND project=? ORDER BY revision DESC LIMIT 5",
          owner,
          id,
        ).all();
        return reply({ history: data.results, revision: row.revision });
      }
      if (params.has("version")) {
        const old = await sql(
          "SELECT document FROM project_history WHERE owner=? AND project=? AND revision=?",
          owner,
          id,
          Number(params.get("version")) || -1,
        ).first();
        if (!old) return failure();
        return reply({
          site: normalize(JSON.parse(old.document)),
          revision: row.revision,
        });
      }
      return reply({
        ...row,
        site: normalize(JSON.parse(row.document)),
        document: undefined,
      });
    }
    const list = await sql(
      "SELECT id,name,revision,updated,deleted FROM projects WHERE owner=? ORDER BY deleted,updated DESC LIMIT 50",
      owner,
    ).all();
    return reply({
      projects: list.results.filter((p) => !p.deleted),
      trash: list.results.filter((p) => p.deleted),
    });
  }
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const { id, revision, action = "save" } = input || {};
  if (
    !goodId(id) ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    !["delete", "restore", "save"].includes(action)
  )
    return reply({ error: "Invalid project" }, 400);
  if (!(await throttle(req, env, "write", 40, 60, owner)))
    return reply({ error: "Please wait before saving again." }, 429);
  if (action !== "save") {
    const flag = action === "delete" ? 1 : 0;
    const r = await sql(
      "UPDATE projects SET deleted=?,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND deleted=? RETURNING revision",
      flag,
      now,
      owner,
      id,
      revision,
      1 - flag,
    ).first();
    return r ? reply(r) : conflict();
  }
  let site;
  try {
    site = normalize(input.site);
  } catch {
    return reply({ error: "Invalid page or section data." }, 400);
  }
  const doc = JSON.stringify(site);
  if (new TextEncoder().encode(doc).length > 750000)
    return reply({ error: "Project too large. Export a backup." }, 413);
  if (!revision) {
    const r = await sql(
      "INSERT INTO projects(id,owner,name,document,revision,updated,deleted) SELECT ?,?,?,?,1,?,0 WHERE (SELECT COUNT(*) FROM projects WHERE owner=?)<50 ON CONFLICT(id) DO NOTHING RETURNING revision",
      id,
      owner,
      site.name,
      doc,
      now,
      owner,
    ).first();
    return r ? reply(r) : conflict();
  }
  const [, result] = await env.DB.batch([
    sql(
      "INSERT INTO project_history SELECT owner,id,revision,name,document,updated FROM projects WHERE owner=? AND id=? AND revision=? AND deleted=0",
      owner,
      id,
      revision,
    ),
    sql(
      "UPDATE projects SET name=?,document=?,updated=?,revision=revision+1 WHERE owner=? AND id=? AND revision=? AND deleted=0 RETURNING revision",
      site.name,
      doc,
      now,
      owner,
      id,
      revision,
    ),
    sql(
      "DELETE FROM project_history WHERE owner=? AND project=? AND revision NOT IN (SELECT revision FROM project_history WHERE owner=? AND project=? ORDER BY revision DESC LIMIT 5)",
      owner,
      id,
      owner,
      id,
    ),
  ]);
  return result.results[0] ? reply(result.results[0]) : conflict();
}
