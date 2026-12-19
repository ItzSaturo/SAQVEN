import {passkeys} from "./passkeys.mjs";
import { release } from "./release.mjs";
import { metrics } from "./metrics.mjs";
import { auth, session, reserve } from "./auth.mjs";
import { generate } from "./ai.mjs";
export default {
  async scheduled(controller,env){
for(const table of ["sessions","challenges","throttles"])await env.DB.prepare('DELETE FROM '+table+' WHERE expires<=?').bind(Date.now()).run()
await env.DB.prepare("DELETE FROM visits WHERE last_day < date('now','-30 days')").run()
await env.DB.prepare("DELETE FROM releases WHERE expires<?").bind(Date.now()-2592000000).run()
},
  async fetch(req, env) {
    const url = new URL(req.url);
    if(!env.APP_ORIGIN&&url.hostname.endsWith('.workers.dev'))env={...env,APP_ORIGIN:url.origin}
    if (url.protocol !== "https:" || url.origin !== env.APP_ORIGIN)
      return new Response("Configure APP_ORIGIN", { status: 503 });
    if(url.pathname==='/api/health'){
      const report = (database) => Response.json({
        ok:database==="ready",database,version:"7.0.0",patch:"interactive-9",
        ai:!!env.AI && env.ENABLE_AI==="yes",
        google:!!(env.GOOGLE_CLIENT_ID?.trim() && env.GOOGLE_CLIENT_SECRET?.trim())
      },{status:database==="ready"?200:503,headers:{"Cache-Control":"no-store"}})
      if (!env.DB?.prepare) return report("missing_binding")
      try {
        const row=await env.DB.prepare("SELECT COUNT(*) AS total FROM sqlite_master WHERE type='table' AND name IN ('accounts','sessions','usage','visits','sales','releases','passkeys','challenges','throttles')").first()
        return report(row?.total===9?"ready":"missing_tables")
      } catch { return report("query_failed") }
    }
    if(url.pathname==='/auth/passkey')return passkeys(req,env)
    if (url.pathname === "/api/region")
      return Response.json(
        { country: req.cf?.country || null },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    if (url.pathname === "/api/release") return release(req, env);
    if (url.pathname.startsWith("/api/admin") || url.pathname === "/api/visit")
      return metrics(req, env);
    if (url.pathname.startsWith("/auth/") || url.pathname === "/api/account")
      return auth(req, env);
    if (req.method === "GET") {
      if (url.pathname === "/") url.pathname = "/welcome.html";
      else if (url.pathname === "/studio") url.pathname = "/index.html";
      else if (url.pathname === "/meow") url.pathname = "/admin.html";
      if(!/^\/[a-z]+\.(html|js|jpg|webp|css)$/.test(url.pathname)&&!url.pathname.startsWith('/assets/'))return new Response('Not found',{status:404})
      const r = await env.ASSETS.fetch(new Request(url));
      const h = new Headers(r.headers);
      h.set("Cache-Control","no-cache")
      h.set("X-Frame-Options", "DENY");
      h.set("Referrer-Policy", "no-referrer");
      h.set("X-Content-Type-Options", "nosniff");
      h.set(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://upload.wikimedia.org; connect-src 'self' data: https://commons.wikimedia.org https://upload.wikimedia.org; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      );
      return new Response(r.body, { headers: h, status: r.status });
    }
    if (
      url.pathname !== "/api/generate" ||
      req.method !== "POST" ||
      req.headers.get("Origin") !== url.origin ||
      req.headers.get("Content-Type") !== "application/json"
    )
      return new Response("", { status: 403 });
    if (!env.AI || env.ENABLE_AI !== "yes")
      return new Response("", { status: 503 });
    if (
      !req.headers.has("content-length") ||
      +req.headers.get("content-length") > 50000
    )
      return new Response("", { status: 413 });
    let phase="database";
    try {
      const user = await session(req, env);
      if (!user) return new Response("", { status: 401 });
      if (!(await reserve(env, user.id)))
        return Response.json({code:"account"},{status:429});
      let cap=Number(env.DAILY_AI_LIMIT||20)
      const take=async()=>Number.isInteger(cap)&&cap>0&&await env.DB.prepare("INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<? RETURNING count").bind("daily:"+Math.floor(Date.now()/86400000),Date.now()+172800000,cap).first();if(!await take())return Response.json({code:"platform"},{status:429})
      phase="provider";
      const input=await req.json();let timeout;
      const data = await Promise.race([
        reliable(input,env,req.signal,take),
        new Promise((_, reject) => (timeout = setTimeout(()=>reject(Error("timeout")), 39000))),
      ]).finally(() => clearTimeout(timeout));
      return Response.json(data, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      const code = phase==="database" ? "database" : diagnose(err);
      return Response.json({code},{status:502});

    }
  },
};
function diagnose(error){
 const m=String(error?.status||'')+' '+String(error?.message||'')
 if(/MODEL_FORMAT/.test(m))return 'format'
 if(/429|quota|rate limit|neurons/i.test(m))return 'quota'
 if(/401|403|unauthorized|permission/i.test(m))return 'permission'
 if(/404|model.*(unavailable|not found|deprecated)/i.test(m))return 'model'
 if(/timeout|timed out/i.test(m))return 'timeout'
 return 'provider'
}
export async function reliable(input,env,signal,take){
 const start=Date.now()
 try{return await generate(input,env,signal)}
 catch(err){
 const code=diagnose(err)
 console.warn('SAQVEN generation',code)
 if(signal.aborted||Date.now()-start>23000||!(code==='format'||/50[0234]|temporar|overload|network/i.test(String(err.status||'')+' '+err.message))||!await take())throw err
 await new Promise(resolve=>setTimeout(resolve,450))
 if(signal.aborted)throw err
 return {...await generate(input,env,signal),retried:true}
 }
}
