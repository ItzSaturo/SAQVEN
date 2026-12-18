import assert from "node:assert/strict";
import { release } from "../release.mjs";
import { database } from "../sqlite.mjs";
import worker from "../worker.mjs";
const origin = "http://127.0.0.1:4173";
const env = { APP_ORIGIN: origin, DB: database(":memory:"), LOCAL_ONLY: true };
const account = "a".repeat(32),
  zone = "b".repeat(32);
let writes = 0,
  exists = false;
async function stub(url, options) {
  const method = options.method || "GET";
  if (method !== "GET") writes++;
  const ok = (x) => Response.json({ success: true, result: x });
  if (url.includes("github.com/")) {
    if (url.endsWith("/repo"))
      return Response.json({
        full_name: "test/repo",
        permissions: { push: true },
        default_branch: "main",
        private: true,
      });
    if (url.endsWith("/refs"))
      assert.match(JSON.parse(options.body).ref, /^refs\/heads\/saqven-/);
    return Response.json({ sha: "foo" });
  }
  if (url.endsWith(".workers.dev/")) return new Response("example");
  if (url.endsWith("/workers/subdomain")) return ok({ subdomain: "demo" });
  if (url.endsWith(zone))
    return ok({
      name: "example.org",
      status: "active",
      account: { id: account },
    });
  if (url.includes("/dns_records")) return ok(exists ? [{}] : []);
  if (url.includes("/domains?")) return ok([]);
  if (url.endsWith("/assets-upload-session")) {
    const entry = JSON.parse(options.body).manifest["/index.html"];
    assert.equal(entry.size, 7);
    assert.equal(entry.hash.length, 32);
    return ok({ jwt: "upload", buckets: [[entry.hash]] });
  }
  if (url.endsWith("?base64=true")) {
    assert.equal(options.headers.Authorization, "Bearer upload");
    assert.equal(await [...options.body.values()][0].text(), btoa("example"));
    return ok({ jwt: "complete" });
  }
  if (method === "PUT" && url.includes("/scripts/")) {
    assert.equal(
      JSON.parse(options.body.get("metadata")).assets.jwt,
      "complete",
    );
    return ok({});
  }
  if (url.endsWith("/subdomain") || url.endsWith("/domains")) return ok({});
  throw Error("Unexpected API call");
}
let request = {
  revision: 1,
  assets: { "index.html": btoa("example") },
  github: { repo: "test/repo", token: "testkey" },
  cloud: { account, domain: "shop.example.org", zone, token: "cfkey" },
};
async function invoke(action, approval) {
  const body = JSON.stringify({ action, approval, request });
  const res = await release(
    new Request(origin + "/api/release", {
      method: "POST",
      headers: {
        origin,
        "Content-Type": "application/json",
        "Content-Length": String(body.length),
      },
      body,
    }),
    env,
    stub,
  );
  return res.json();
}
exists = true;
assert.match((await invoke("review")).error, /already has DNS/);
exists = false;
const { approval } = await invoke("review");
assert.ok(approval);
request.revision++;
assert.match((await invoke("publish", approval)).error, /expired/);
request.revision--;
assert.equal(writes, 0);
const r = await invoke("publish", approval);
assert.ok(r.receipt?.verified, JSON.stringify(r));
assert.equal(r.receipt.hostname, "shop.example.org");
assert.ok(r.receipt.git);
let before = writes;
assert.ok((await invoke("publish", approval)).error);
assert.equal(writes, before);
for (const country of ["IN", "US"]) {
  const req = new Request("https://studio.example/api/region");
  req.cf = { country };
  const resp = await worker.fetch(req, {
    APP_ORIGIN: "https://studio.example",
  });
  assert.equal((await resp.json()).country, country);
}
console.log("Deployment and region fixtures passed");
