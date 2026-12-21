import { session } from "./auth.mjs";
import { staticZip } from "./staticzip.mjs";
import { gate, throttle } from "./guards.mjs";
const sha = async (data) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), (v) =>
    v.toString(16).padStart(2, "0"),
  ).join("");
const utf = (s) => new TextEncoder().encode(s);
const json = (value, status = 200) =>
  Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
const mime = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  txt: "text/plain",
  jpg: "image/jpeg",
  webp: "image/webp",
};
const requireOK = (ok, why) => {
  if (!ok) throw new SafeError(why);
};
class SafeError extends Error {}
const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const sql = (env, q, ...a) => env.DB.prepare(q).bind(...a);
function binary(s) {
  requireOK(
    typeof s === "string" && /^[a-zA-Z0-9+/]+={0,2}$/.test(s),
    "Bad file encoding",
  );
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
async function api(call, url, token, method = "GET", body) {
  const headers = {
    Authorization: "Bearer " + token,
    "User-Agent": "SAQVEN-Studio",
    Accept: "application/json",
  };
  if (body && !(body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(body);
  }
  const r = await call(url, {
    method,
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  requireOK(
    r.ok,
    "Provider returned HTTP " +
      r.status +
      ". Check access, limits and destination.",
  );
  const data = await r.json();
  requireOK(data.success !== false, "Provider rejected the request.");
  return data;
}
export async function release(req, env, call = fetch) {
  const local =
    env.LOCAL_ONLY === true &&
    ["http://127.0.0.1:4173", "http://localhost:4173"].includes(
      new URL(req.url).origin,
    );
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== env.APP_ORIGIN ||
    req.headers.get("content-type") !== "application/json"
  )
    return json({ error: "Origin rejected" }, 403);
  const user = local ? { id: "local" } : await session(req, env);
  if (!user) return json({ error: "Sign in before publishing." }, 401);
  if (!local && env.ENABLE_RELEASES !== "yes")
    return json({ error: "Publishing is disabled on this server." }, 403);
  if (
    !req.headers.has("content-length") ||
    Number(req.headers.get("content-length")) > 16000000
  )
    return json({ error: "Use ZIP export for larger projects." }, 413);
  if (!(await gate(env, "publishing")))
    return json({ error: "Publishing paused by owner." }, 503);
  if (!(await throttle(req, env, "release", 12, 60, user.id)))
    return json({ error: "Too many release requests." }, 429);
  let consumed = false,
    id,
    receipt = {};
  try {
    const { action, request, approval } = await req.json();
    requireOK(["review", "publish"].includes(action), "Invalid action.");
    const { github, cloud, netlify, vercel, assets, revision } = request;
    requireOK(
      (github || cloud || netlify || vercel) &&
        Number.isSafeInteger(revision) &&
        revision > 0,
      "Choose a destination.",
    );
    requireOK(
      assets &&
        Object.hasOwn(assets, "index.html") &&
        Object.keys(assets).length <= 64,
      "Expected 1–64 static files.",
    );
    requireOK(
      !(vercel || netlify) ||
        [github, cloud, netlify, vercel].filter(Boolean).length === 1,
      "Review this provider separately.",
    );
    for (const provider of [github, cloud, netlify, vercel].filter(Boolean))
      requireOK(
        typeof provider.token === "string" &&
          /^[!-~]{1,4096}$/.test(provider.token),
        "Use a valid scoped token.",
      );
    const entries = Object.entries(assets);
    for (const [path, value] of entries) {
      requireOK(
        /^(?:[a-z0-9-]{1,90}\.html|style\.css|cart\.js|payments\.js|interactions\.js|PHOTO-CREDITS\.txt|[\w-]{1,90}\.(jpg|webp))$/.test(
          path,
        ) && typeof value === "string",
        "Invalid static file.",
      );
    }
    for (const [, data] of entries) binary(data);
    const digest = await sha(utf(JSON.stringify(request)));
    id = action === "review" ? crypto.randomUUID() : approval;
    requireOK(
      typeof id === "string" && /^[a-f0-9-]{36}$/.test(id),
      "Review the revision first.",
    );
    const branch = "saqven-" + id.replaceAll("-", "").slice(0, 20);
    let git, cf, zone, sub, visibility;
    if (netlify) {
      requireOK(
        typeof netlify.token === "string" && netlify.token.length > 0,
        "Netlify token required.",
      );
      await api(call, "https://api.netlify.com/api/v1/accounts", netlify.token);
    }
    const teamQuery = vercel?.team
      ? "?teamId=" + encodeURIComponent(vercel.team)
      : "";
    if (vercel) {
      requireOK(
        typeof vercel.token === "string" &&
          vercel.token.length > 0 &&
          (!vercel.team || /^team_[a-zA-Z0-9]+$/.test(vercel.team)),
        "Vercel token or team ID invalid.",
      );
      await api(
        call,
        vercel.team
          ? "https://api.vercel.com/v2/teams/" + encodeURIComponent(vercel.team)
          : "https://api.vercel.com/v2/user",
        vercel.token,
      );
    }
    if (github) {
      requireOK(
        /^[\w-]+\/[\w.-]+$/.test(github.repo) &&
          !github.repo.includes("..") &&
          !github.repo.endsWith("/.") &&
          github.token,
        "Enter owner/repository and a repository token.",
      );
      git = (suffix, ...args) =>
        api(
          call,
          "https://api.github.com/repos/" + github.repo + suffix,
          github.token,
          ...args,
        );
      const repo = await git("");
      requireOK(
        repo.permissions?.push &&
          !repo.archived &&
          repo.full_name.toLowerCase() === github.repo.toLowerCase(),
        "Select an initialized repository with write access.",
      );
      await git("/git/ref/heads/" + encodeURIComponent(repo.default_branch));
      visibility = repo.private ? "Private" : "Public";
    }
    if (cloud) {
      requireOK(
        /^[0-9a-f]{32}$/i.test(cloud.account) && cloud.token,
        "Enter a Cloudflare account ID and scoped token.",
      );
      const root = "https://api.cloudflare.com/client/v4";
      cf = async (path, method, body, token = cloud.token) =>
        (
          await api(
            call,
            root + "/accounts/" + cloud.account + "/workers" + path,
            token,
            method,
            body,
          )
        ).result;
      sub = (await cf("/subdomain")).subdomain;
      requireOK(label.test(sub) && sub, "Missing workers.dev subdomain.");
      if (cloud.domain) {
        const parts = cloud.domain.split(".");
        requireOK(
          parts.length >= 2 &&
            parts.every((x) => label.test(x)) &&
            cloud.domain.length <= 253 &&
            /^[a-f0-9]{32}$/i.test(cloud.zone),
          "Enter a hostname and its Cloudflare zone ID.",
        );
        zone = (await api(call, root + "/zones/" + cloud.zone, cloud.token))
          .result;
        requireOK(
          zone.account.id === cloud.account &&
            zone.status === "active" &&
            (zone.name === cloud.domain ||
              cloud.domain.endsWith("." + zone.name)),
          "Domain must be in an active zone in the same account.",
        );
        const dns = await api(
          call,
          root + "/zones/" + cloud.zone + "/dns_records?name=" + cloud.domain,
          cloud.token,
        );
        requireOK(
          Array.isArray(dns.result) && dns.result.length === 0,
          "Hostname already has DNS records. Choose an unused subdomain.",
        );
        const existing = await cf("/domains?hostname=" + cloud.domain);
        requireOK(
          Array.isArray(existing) &&
            !existing.some((d) => d.hostname === cloud.domain),
          "Hostname already attached.",
        );
      }
    }
    const summary = {
      branch,
      visibility,
      sub,
      files: entries.length,
      revision,
      domain: cloud?.domain || "",
      extra: netlify ? "Netlify new site" : vercel ? "Vercel new project" : "",
    };
    const seal = await sha(utf(digest + JSON.stringify(summary)));
    if (action === "review") {
      await sql(
        env,
        "INSERT INTO releases(id,owner,digest,phase,expires) VALUES(?,?,?,?,?)",
        id,
        user.id,
        seal,
        "review",
        Date.now() + 300000,
      ).run();
      return json({ ...summary, approval: id });
    }
    const lock = await sql(
      env,
      "UPDATE releases SET phase='sending' WHERE id=? AND owner=? AND digest=? AND phase='review' AND expires>? RETURNING id",
      id,
      user.id,
      seal,
      Date.now(),
    ).first();
    requireOK(
      lock,
      "Review expired, changed or already submitted. Check your provider before retrying.",
    );
    consumed = true;
    if (netlify) {
      const r = await call("https://api.netlify.com/api/v1/sites", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + netlify.token,
          "Content-Type": "application/zip",
        },
        body: staticZip(entries.map(([name, value]) => [name, binary(value)])),
        redirect: "error",
        signal: AbortSignal.timeout(40000),
      });
      requireOK(r.ok, "Netlify deployment request failed.");
      const data = await r.json();
      receipt.netlify = String(data.id || "");
      const href = data.ssl_url || data.url;
      if (
        typeof href === "string" &&
        /^https:\/\/[a-z0-9-]+\.netlify\.app\/?$/i.test(href)
      )
        receipt.url = href;
      receipt.state = "submitted";
    }
    if (vercel) {
      const assets = [];
      for (const [file, value] of entries) {
        const raw = binary(value);
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-1", raw)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        const r = await call("https://api.vercel.com/v2/files" + teamQuery, {
          method: "POST",
          headers: {
            Authorization: "Bearer " + vercel.token,
            "Content-Type": "application/octet-stream",
            "x-vercel-digest": hash,
          },
          body: raw,
          redirect: "error",
          signal: AbortSignal.timeout(30000),
        });
        requireOK(r.ok, "Vercel file upload failed.");
        assets.push({ file, sha: hash, size: raw.length });
      }
      const data = await api(
        call,
        "https://api.vercel.com/v13/deployments" + teamQuery,
        vercel.token,
        "POST",
        {
          name: branch,
          files: assets,
          projectSettings: {
            framework: null,
            buildCommand: null,
            outputDirectory: null,
          },
        },
      );
      receipt.vercel = String(data.id || "");
      if (
        typeof data.url === "string" &&
        /^[a-z0-9.-]+\.vercel\.app$/i.test(data.url)
      )
        receipt.url = "https://" + data.url;
      receipt.state = data.readyState || "submitted";
    }
    if (git) {
      const tree = [];
      for (const [path, content] of entries) {
        const blob = await git("/git/blobs", "POST", {
          content,
          encoding: "base64",
        });
        tree.push({ path, mode: "100644", type: "blob", sha: blob.sha });
      }
      const root = await git("/git/trees", "POST", { tree });
      const commit = await git("/git/commits", "POST", {
        message: "SAQVEN static release v" + revision,
        tree: root.sha,
        parents: [],
      });
      await git("/git/refs", "POST", {
        ref: "refs/heads/" + branch,
        sha: commit.sha,
      });
      receipt.git = "https://github.com/" + github.repo + "/tree/" + branch;
    }
    if (cf) {
      const manifest = {},
        objects = {};
      for (const [name, data] of entries) {
        const type = mime[name.split(".").pop()],
          raw = binary(data),
          hash = (await sha(utf(type + ":" + data))).slice(0, 32);
        manifest["/" + name] = { hash, size: raw.byteLength };
        objects[hash] = { data, type };
      }
      const path = "/scripts/" + branch;
      const upload = await cf(path + "/assets-upload-session", "POST", {
        manifest,
      });
      let jwt = upload.buckets.length ? null : upload.jwt;
      for (const bucket of upload.buckets) {
        const form = new FormData();
        for (const hash of bucket) {
          const { data, type } = objects[hash];
          form.append(hash, new Blob([data], { type }), hash);
        }
        const done = await cf(
          "/assets/upload?base64=true",
          "POST",
          form,
          upload.jwt,
        );
        if (done.jwt) jwt = done.jwt;
      }
      requireOK(jwt, "No completion receipt for assets.");
      const form = new FormData();
      form.append(
        "metadata",
        JSON.stringify({ assets: { jwt }, compatibility_date: "2026-05-01" }),
      );
      await cf(path, "PUT", form);
      receipt.worker = branch;
      await cf(path + "/subdomain", "POST", {
        enabled: true,
        previews_enabled: false,
      });
      receipt.url = "https://" + branch + "." + sub + ".workers.dev/";
      if (zone) {
        await cf("/domains", "PUT", {
          hostname: cloud.domain,
          service: branch,
          environment: "production",
          zone_id: cloud.zone,
        });
        receipt.hostname = cloud.domain;
      }
      try {
        const check = await call(receipt.url, {
          redirect: "error",
          signal: AbortSignal.timeout(7000),
        });
        receipt.verified =
          check.ok &&
          (await sha(await check.arrayBuffer())) ===
            (await sha(binary(assets["index.html"])));
      } catch {
        receipt.verified = false;
      }
    }
    await sql(
      env,
      "UPDATE releases SET phase='submitted',receipt=? WHERE id=?",
      JSON.stringify(receipt),
      id,
    ).run();
    return json({ receipt });
  } catch (err) {
    if (consumed)
      await Promise.resolve(
        sql(
          env,
          "UPDATE releases SET phase='unknown',receipt=? WHERE id=?",
          JSON.stringify(receipt),
          id,
        ).run(),
      ).catch(() => {});
    return json(
      {
        error:
          (err instanceof SafeError
            ? err.message
            : "Could not complete the provider request.") +
          (consumed
            ? " Outcome may be partial. Check both accounts before retrying."
            : ""),
        receipt,
      },
      consumed ? 502 : 400,
    );
  }
}
