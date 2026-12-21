import assert from "node:assert/strict";
import { database } from "../sqlite.mjs";
import { auth, session } from "../auth.mjs";
import worker from "../worker.mjs";
const origin = "https://studio.example";
const env = {
  APP_ORIGIN: origin,
  DB: database(":memory:"),
  GITHUB_CLIENT_ID: "fixture",
  GOOGLE_CLIENT_ID: "fixture",
  GOOGLE_CLIENT_SECRET: "fake",
  GITHUB_CLIENT_SECRET: "fake",
  ENABLE_AI: "yes",
  AI: { run: async () => ({ response: '{"title":"A"}' }) },
};
const request = (path, cookie = "", post = false) =>
  new Request(origin + path, {
    method: post ? "POST" : "GET",
    headers: {
      cookie,
      origin,
      "content-type": "application/json",
      "content-length": "100",
    },
    body:
      path === "/api/generate"
        ? JSON.stringify({
            brief: "A",
            title: "A",
            body: "A",
            button: "A",
            page: "home",
            kind: "Travel",
          })
        : undefined,
  });
let ids = new Set();
for (let provider of ["google", "github"]) {
  const base = "/auth/" + provider + "/";
  let reply = await auth(request(base + "start"), env);
  const flow = reply.headers.get("set-cookie").split(";")[0];
  const u = new URL(reply.headers.get("location"));
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  const callback = base + "callback?code=test&state=";
  assert.equal(
    (await auth(request(callback + "wrong", flow), env)).headers.get(
      "location",
    ),
    "/studio#auth-error",
  );
  const res = await auth(
    request(callback + u.searchParams.get("state"), flow),
    env,
    async (url, opts) =>
      Response.json(
        opts.method === "POST"
          ? { access_token: "fixture" }
          : { name: "Demo", sub: "123", id: 123 },
      ),
  );
  const cookie = res.headers.getSetCookie()[1].split(";")[0];
  let user = await session(request("/", cookie), env);
  assert.equal(user.provider, provider);
  ids.add(user.id);
  assert.equal(
    (await worker.fetch(request("/api/admin", cookie), env)).status,
    403,
  );
  // Legacy owner IDs no longer authorize the dashboard.
  env.ADMIN_ACCOUNT_ID = user.id;
  assert.equal(
    (await worker.fetch(request("/api/admin", cookie), env)).status,
    403,
  );
  assert.equal(
    (await worker.fetch(request("/api/admin/login", cookie, true), env)).status,
    503,
  );
  for (let i = 0; i < 6; i++)
    assert.equal(
      (await worker.fetch(request("/api/generate", cookie, true), env)).status,
      i === 5 ? 429 : 200,
    );
  await auth(request("/auth/logout", cookie, true), env);
  assert.equal(await session(request("/", cookie), env), null);
}
assert.equal(ids.size, 2);
assert.equal(
  (await worker.fetch(request("/api/generate", "", true), env)).status,
  401,
);
console.log(
  "Two provider flows, bad state, isolation, usage and logout passed",
);
const providerStart=await auth(request('/auth/google/start'),env)
const googleURL=new URL(providerStart.headers.get('location'))
assert.equal(googleURL.searchParams.get('redirect_uri'),origin+'/auth/google/callback')
const failure=await auth(request('/auth/google/callback?code=test&state='+googleURL.searchParams.get('state'), providerStart.headers.get('set-cookie').split(';')[0]),env,async()=>new Response('',{status:400}))
assert.equal(failure.headers.get('location'),'/studio#auth-error-token')
for (const [error,stage] of [['invalid_client','client'],['invalid_grant','grant'],['redirect_uri_mismatch','redirect'],['invalid_request','request'],['unknown','token']]){
 let form
 const reply=await auth(request('/auth/google/callback?code=test&state='+googleURL.searchParams.get('state'),providerStart.headers.get('set-cookie').split(';')[0]),env,async(url,opts)=>{
   form=opts
   return Response.json({error,error_description:"private"},{status:400})
 })
 assert.equal(form.headers["Content-Type"],"application/x-www-form-urlencoded")
 assert.equal(new URLSearchParams(form.body).get('redirect_uri'),origin+'/auth/google/callback')
 assert.equal(reply.headers.get('location'),'/studio#auth-error-'+stage)
}
