import worker from "./worker.mjs";
import { release } from "./release.mjs";
import { passkeys } from "./passkeys.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { generate } from "./ai.mjs";
const host = "127.0.0.1:4173";
import { database } from "./sqlite.mjs";
import { auth } from "./auth.mjs";
import { metrics } from "./metrics.mjs";
import { builderAPI } from "./builder.mjs";
const config = {
  LOCAL_ONLY: true,
  ...process.env,
  APP_ORIGIN: "http://" + host,
  DB: database("accounts.sqlite"),
};
http
  .createServer(async (req, res) => {
    function send(status, data = "", mime = "text/plain") {
      res.writeHead(status, {
        "Content-Type": mime,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      });
      res.end(data);
    }
    if (![host, "localhost:4173"].includes(req.headers.host)) return send(403);
    const base = "http://" + req.headers.host;
    const scoped = { ...config, APP_ORIGIN: base };
    if (req.url === "/auth/passkey") {
      try {
        let body = "";
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 32000) return send(413);
        }
        let r = await passkeys(
          new Request(base + req.url, {
            method: req.method,
            body: body || undefined,
            headers: req.headers,
          }),
          scoped,
        );
        res.writeHead(r.status, {
          ...Object.fromEntries(r.headers),
          "set-cookie": r.headers.getSetCookie(),
        });
        res.end(await r.text());
      } catch {
        send(400);
      }
      return;
    }

    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    if (
      ["/api/builder", "/api/projects", "/api/builderusage"].includes(
        new URL(req.url, base).pathname,
      )
    ) {
      try {
        let chunks = [],
          size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 900000) return send(413);
          chunks.push(chunk);
        }
        const reply = await builderAPI(
          new Request(base + req.url, {
            method: req.method,
            headers: req.headers,
            body: size ? Buffer.concat(chunks) : undefined,
          }),
          scoped,
        );
        return send(reply.status, await reply.text(), "application/json");
      } catch {
        return send(503);
      }
    }
    if (req.url === "/api/region")
      return send(
        200,
        JSON.stringify({ country: process.env.SAQVEN_COUNTRY || null }),
        "application/json",
      );
    if (req.url === "/api/release") {
      try {
        if (
          req.method !== "POST" ||
          req.headers.origin !== base ||
          Number(req.headers["content-length"]) > 16000000
        )
          return send(403);
        let raw = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 16000000) return send(413);
        }
        const reply = await release(
          new Request(base + req.url, {
            method: "POST",
            headers: req.headers,
            body: raw,
          }),
          scoped,
        );
        return send(reply.status, await reply.text(), "application/json");
      } catch {
        return send(503);
      }
    }
    if (req.url.startsWith("/api/admin") || req.url === "/api/visit") {
      try {
        let raw = "";
        for await (let chunk of req) {
          raw += chunk;
          if (raw.length > 2048) return send(413);
        }
        let r = await metrics(
          new Request(base + req.url, {
            method: req.method,
            headers: req.headers,
            body: raw || undefined,
          }),
          scoped,
        );
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(await r.text());
      } catch {
        send(503);
      }
      return;
    }
    if (req.url.startsWith("/auth/") || req.url === "/api/account") {
      try {
        const response = await auth(
          new Request(base + req.url, {
            method: req.method,
            headers: req.headers,
          }),
          scoped,
        );
        const headers = Object.fromEntries(response.headers);
        headers["set-cookie"] = response.headers.getSetCookie();
        res.writeHead(response.status, headers);
        res.end(await response.text());
      } catch {
        send(503);
      }
      return;
    }
    if (req.method === "POST" && req.url === "/api/generate") {
      if (
        req.headers.origin !== base ||
        req.headers["content-type"] !== "application/json"
      )
        return send(403);
      if (!process.env.CF_AI_TOKEN || !process.env.CF_ACCOUNT_ID)
        return send(503);
      let stop = new AbortController();
      res.on("close", () => stop.abort());
      try {
        let raw = "";
        req.setEncoding("utf8");
        for await (let c of req) {
          raw += c;
          if (raw.length > 48000) return send(413);
        }
        let data = await generate(
          JSON.parse(raw),
          process.env,
          AbortSignal.any([stop.signal, AbortSignal.timeout(40000)]),
        );
        send(200, JSON.stringify(data), "application/json");
      } catch {
        send(502);
      }
      return;
    }
    // Use the hosted HTML policy and nonce generation on loopback too.
    if (
      req.method !== "GET" ||
      !/^\/(?:|studio|builder|meow|[a-z]+\.(?:html|css|js|webp|jpg))$/.test(
        req.url.split("?")[0],
      )
    )
      return send(404);
    const origin = "https://loopback.invalid";
    try {
      const result = await worker.fetch(new Request(origin + req.url), {
        APP_ORIGIN: origin,
        ASSETS: {
          fetch: async (request) => {
            const path = new URL(request.url).pathname;
            if (!/^\/[a-z]+\.(?:html|css|js|webp|jpg)$/.test(path))
              return new Response(null, { status: 404 });
            const type = {
              html: "text/html; charset=utf-8",
              css: "text/css",
              js: "text/javascript",
              webp: "image/webp",
              jpg: "image/jpeg",
            }[path.split(".")[1]];
            return new Response(
              await readFile(new URL("./dist" + path, import.meta.url)),
              { headers: { "Content-Type": type } },
            );
          },
        },
      });
      const headers = Object.fromEntries(result.headers);
      delete headers["strict-transport-security"];
      res.writeHead(result.status, headers);
      res.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      send(404);
    }
  })
  .listen(4173, "127.0.0.1", () => console.log("SAQVEN Studio http://" + host));
