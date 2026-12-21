import { session } from "./auth.mjs";
import { normalize, MAX_PAGES } from "./dist/engine.js";
const json = (data, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
const sql = (env, q, ...args) => env.DB.prepare(q).bind(...args);
import { admission, gate, record, limit, throttle } from "./guards.mjs";
import { projects } from "./projects.mjs";
async function body(req, limit = 900000) {
  const reader = req.body?.getReader();
  if (!reader) throw Error("Missing body");
  let chunks = [],
    size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw Error("Request too large");
    }
    chunks.push(value);
  }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    data.set(chunk, offset);
    offset += chunk.length;
  }
  return JSON.parse(new TextDecoder().decode(data));
}
export async function buildSite(input, env, take) {
  const prompt =
    typeof input.prompt === "string" ? input.prompt.trim().slice(0, 6000) : "";
  const count = Number(input.count);
  if (!prompt || !Number.isInteger(count) || count < 1 || count > MAX_PAGES)
    throw Error("INVALID");
  const existing = input.site ? normalize(input.site) : null;
  const task = input.task || "plan";
  if (
    !["plan", "page"].includes(task) ||
    (task === "page" &&
      (!existing || !existing.pages.some((p) => p.id === input.page)))
  )
    throw Error("INVALID");
  const system =
    task === "plan"
      ? "Design a website specification based on the user brief. Return JSON only: {name,description,theme:{bg,fg,accent,font,motion},pages:[{id,title,sections:[{type,title,body,button,target,layout,align,items:[{title,body}],email}]}]}. Return exactly the requested page count, first id index, other ids unique lowercase hyphenated. Supply specific copy and a visually coherent design. For each page return a short outline with 1-3 sections. Use types hero,text,cards,gallery,faq,contact,products; layout split,stack,wide. Target must be a page id. No HTML or JavaScript. Do not invent factual claims, prices or contact details."
      : "Expand or edit just the selected page using the brief and website context. Return JSON only: {sections:[{type,title,body,button,target,layout,align,items:[{title,body}],email}]}. 1-10 complete sections, meaningful copy, diverse appropriate section types hero,text,cards,gallery,faq,contact,products. Layout split,stack,wide. Internal targets must match existing page ids. Preserve facts and relevant existing content. No HTML or JavaScript. Do not invent addresses, prices, endorsements or services.";
  const model = env.CF_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const context = existing
    ? {
        name: existing.name,
        theme: existing.theme,
        pages: existing.pages.map((p) => ({ id: p.id, title: p.title })),
        selected: existing.pages
          .find((p) => p.id === input.page)
          ?.sections.map(({ image, ...s }) => s),
      }
    : null;
  let last;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!(await take())) throw Error("LIMIT");
    let res;
    try {
      const params = {
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify({ prompt, count, context }) },
        ],
        max_tokens: task === "plan" ? Math.min(5200, 700 + count * 210) : 2600,
      };
      if (env.AI) {
        let timeout;
        try {
          res = await Promise.race([
            env.AI.run(model, params),
            new Promise((_, reject) => {
              timeout = setTimeout(() => reject(Error("TIMEOUT")), 40000);
            }),
          ]);
        } finally {
          clearTimeout(timeout);
        }
      } else {
        const r = await fetch(
          "https://api.cloudflare.com/client/v4/accounts/" +
            encodeURIComponent(env.CF_ACCOUNT_ID) +
            "/ai/run/" +
            model,
          {
            method: "POST",
            headers: {
              Authorization: "Bearer " + env.CF_AI_TOKEN,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(params),
            signal: AbortSignal.timeout(35000),
          },
        );
        if (!r.ok) throw Error("Provider HTTP " + r.status);
        res = (await r.json()).result;
      }
    } catch (e) {
      if (/429|quota|neurons/i.test(String(e))) throw Error("QUOTA");
      if (
        attempt === 0 &&
        /50[0234]|temporar|overload|network/i.test(String(e))
      )
        continue;
      throw Error("PROVIDER");
    }
    try {
      let raw =
        typeof res.response === "string"
          ? JSON.parse(
              res.response
                .trim()
                .replace(/^\x60\x60\x60(?:json)?\s*|\s*\x60\x60\x60$/gi, ""),
            )
          : res.response;
      if (task === "page")
        raw = {
          ...existing,
          pages: existing.pages.map((p) =>
            p.id === input.page
              ? {
                  ...p,
                  sections: raw.sections.map((s, i) => ({
                    ...s,
                    image:
                      p.sections[i]?.title === s.title
                        ? p.sections[i].image
                        : "",
                    credit:
                      p.sections[i]?.title === s.title
                        ? p.sections[i].credit
                        : "",
                  })),
                }
              : p,
          ),
        };
      const site = normalize(raw);
      if (task === "plan" && site.pages.length !== count)
        throw Error("Page count");
      return {
        site,
        model,
        tokens: res.usage?.total_tokens ?? null,
        retried: attempt > 0,
      };
    } catch (e) {
      last = e;
    }
  }
  throw Error("FORMAT");
}
export async function builderAPI(req, env) {
  const u = new URL(req.url);
  const local =
    env.LOCAL_ONLY === true &&
    ["http://127.0.0.1:4173", "http://localhost:4173"].includes(u.origin);
  if (
    req.method === "POST" &&
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return json({ error: "JSON required" }, 415);
  let user;
  try {
    user = local ? { id: "local-v18" } : await session(req, env);
  } catch {
    return json({ error: "Account database unavailable." }, 503);
  }
  if (!user) return json({ error: "Sign in to save or use AI." }, 401);
  if (req.method !== "GET" && req.headers.get("origin") !== u.origin)
    return json({ error: "Origin rejected" }, 403);
  try {
    if (u.pathname === "/api/projects")
      return await projects(
        req,
        env,
        user.id,
        req.method === "POST" ? await body(req) : null,
      );
    if (u.pathname === "/api/builderusage") {
      if (req.method !== "GET")
        return json({ error: "Method not allowed" }, 405);
      const day = new Date().toISOString().slice(0, 10),
        bucket = "daily:" + Math.floor(Date.now() / 86400000);
      const personal = await sql(
        env,
        "SELECT count FROM usage WHERE day=? AND account=?",
        day,
        user.id,
      ).first();
      const shared = await sql(
        env,
        "SELECT SUM(count) AS count FROM usage WHERE day=?",
        day,
      ).first();
      return json({
        personal: personal?.count || 0,
        personalLimit: limit(env.DAILY_USER_LIMIT, 5, 100),
        shared: shared?.count || 0,
        sharedLimit: limit(env.DAILY_AI_LIMIT, 20, 500),
        reset: "00:00 UTC",
        note: "Application attempt limits, not Cloudflare neuron budget",
      });
    }
    if (u.pathname === "/api/builder") {
      if (req.method !== "POST")
        return json({ error: "Method not allowed" }, 405);
      if (
        (!env.AI || env.ENABLE_AI !== "yes") &&
        !(local && env.CF_AI_TOKEN && env.CF_ACCOUNT_ID)
      )
        return json({ error: "AI is not configured" }, 503);
      const input = await body(req);
      if (!(await gate(env, "ai")))
        return json({ error: "AI temporarily paused" }, 503);
      if (!(await throttle(req, env, "builder", 12, 60, user.id)))
        return json({ error: "Please wait a minute." }, 429);
      const take = async () => !(await admission(env, user.id));
      try {
        const result = await buildSite(input, env, take);
        await record(env, "ai.ok", user.id, result.tokens);
        return json(result);
      } catch (e) {
        await record(env, "ai.failed", user.id);
        throw e;
      }
    }
    return json({ error: "Unknown route" }, 404);
  } catch (e) {
    if (e instanceof SyntaxError || e.message === "Missing body")
      return json({ error: "Invalid JSON" }, 400);
    if (e.message === "Request too large")
      return json({ error: "Request too large" }, 413);
    const code = String(e.message);
    return json(
      {
        error:
          {
            LIMIT: "Daily SAQVEN AI limit reached.",
            QUOTA: "Cloudflare AI quota or rate limit reached.",
            PROVIDER: "AI provider unavailable.",
            FORMAT:
              "AI returned invalid output twice. Your previous site is unchanged.",
            INVALID: "Invalid generation request.",
          }[code] ||
          "Could not complete request. Check database migration and input.",
      },
      code === "LIMIT" || code === "QUOTA"
        ? 429
        : code === "INVALID"
          ? 400
          : 502,
    );
  }
}
