const providers = {
  google: [
    "https://accounts.google.com/o/oauth2/v2/auth",
    "https://oauth2.googleapis.com/token",
    "https://openidconnect.googleapis.com/v1/userinfo",
    "openid profile",
  ],
  github: [
    "https://github.com/login/oauth/authorize",
    "https://github.com/login/oauth/access_token",
    "https://api.github.com/user",
    "",
  ],
};
const random = () =>
  crypto.randomUUID().replaceAll("-", "") +
  crypto.randomUUID().replaceAll("-", "");
async function hash(value) {
  return btoa(
    String.fromCharCode(
      ...new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
      ),
    ),
  )
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
const sql = (env, q, ...args) => env.DB.prepare(q).bind(...args);
function cookie(req, k) {
  return (
    (req.headers.get("cookie") || "")
      .split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith(k + "="))
      ?.slice(k.length + 1) || ""
  );
}
function key(req, k) {
  return (req.url.startsWith("https:") ? "__Host-" : "") + "sq_" + k;
}
function set(req, k, v, age) {
  return (
    key(req, k) +
    "=" +
    v +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    age +
    (req.url.startsWith("https:") ? "; Secure" : "")
  );
}
export async function session(req, env) {
  const token = cookie(req, key(req, "sid"));
  return token && env.DB
    ? await sql(
        env,
        "SELECT id,name,provider FROM accounts JOIN sessions ON accounts.id=sessions.account WHERE hash=? AND expires>?",
        await hash(token),
        Date.now(),
      ).first()
    : null;
}
export async function auth(req, env, request = fetch) {
  const { pathname, origin, searchParams: q } = new URL(req.url);
  const headers = new Headers({
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  });
  const redirect = (where) => {
    headers.set("location", where);
    return new Response(null, { status: 303, headers });
  };
  const enabled = Object.keys(providers).filter(
    (k) =>
      env.DB &&
      origin === env.APP_ORIGIN &&
      env[k.toUpperCase() + "_CLIENT_ID"]?.trim() &&
      env[k.toUpperCase() + "_CLIENT_SECRET"]?.trim(),
  );
  if (pathname === "/api/account") {
    const user = await session(req, env);
    let plan = "Free";
    let validUntil = 0;
    if (user && env.DB) {
      try {
        const subscription = await sql(
          env,
          "SELECT plan,valid_until FROM subscriptions WHERE account=? AND valid_until>?",
          user.id,
          Date.now(),
        ).first();
        if (subscription) {
          plan = subscription.plan;
          validUntil = Number(subscription.valid_until);
        }
      } catch {}
    }
    return Response.json(
      {
        user,
        plan,
        validUntil,
        enabled,
        releases: env.LOCAL_ONLY === true || env.ENABLE_RELEASES === "yes",
        local: env.LOCAL_ONLY === true,
        ai:
          (env.ENABLE_AI === "yes" && !!env.AI) ||
          !!(env.CF_AI_TOKEN && env.CF_ACCOUNT_ID),
      },
      { headers },
    );
  }
  if (
    pathname === "/auth/logout" &&
    req.method === "POST" &&
    req.headers.get("origin") === origin
  ) {
    if (env.DB)
      await sql(
        env,
        "DELETE FROM sessions WHERE hash=?",
        await hash(cookie(req, key(req, "sid"))),
      ).run();
    headers.append("set-cookie", set(req, "sid", "", 0));
    return redirect("/studio");
  }
  let [, , provider, action] = pathname.split("/");
  if (req.method !== "GET" || !enabled.includes(provider))
    return new Response("Account provider unavailable", {
      status: 403,
      headers,
    });
  let [authorize, token, profile, scope] = providers[provider],
    client_id = env[provider.toUpperCase() + "_CLIENT_ID"]?.trim(),
    redirect_uri = origin + "/auth/" + provider + "/callback";
  if (action === "start") {
    let state = random(),
      verifier = random();
    headers.append(
      "set-cookie",
      set(req, "flow", [provider, state, verifier, Date.now()].join("."), 600),
    );
    return redirect(
      authorize +
        "?" +
        new URLSearchParams({
          client_id,
          redirect_uri,
          state,
          scope,
          response_type: "code",
          code_challenge: await hash(verifier),
          code_challenge_method: "S256",
        }),
    );
  }
  let [issuer, state, verifier, time] = cookie(req, key(req, "flow")).split(
    ".",
  );
  headers.append("set-cookie", set(req, "flow", "", 0));
  if (
    action !== "callback" ||
    provider !== issuer ||
    !state ||
    q.get("state") !== state ||
    !q.get("code") ||
    !Number.isSafeInteger(Number(time)) ||
    Number(time) > Date.now() ||
    Date.now() - Number(time) >= 600000
  )
    return redirect("/studio#auth-error");
  let stage = "token";
  try {
    const json = async (url, options) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 12000);
      try {
        const r = await request(url, {
          ...options,
          redirect: "error",
          signal: controller.signal,
        });
        const data = await r.json().catch(() => null);
        if (!r.ok || !data || data.error) {
          if (stage === "token") {
            const code = data?.error;
            if (
              [
                "invalid_client",
                "incorrect_client_credentials",
                "unauthorized_client",
              ].includes(code)
            )
              stage = "client";
            else if (["invalid_grant", "bad_verification_code"].includes(code))
              stage = "grant";
            else if (
              ["redirect_uri_mismatch", "redirect_uri_invalid"].includes(code)
            )
              stage = "redirect";
            else if (code === "invalid_request") stage = "request";
            else if (r.status === 429 || r.status >= 500) stage = "busy";
          }
          throw Error("Provider rejected request");
        }
        return data;
      } catch (error) {
        if (
          stage === "token" &&
          (controller.signal.aborted || error instanceof TypeError)
        )
          stage = "network";
        throw error;
      } finally {
        clearTimeout(timer);
      }
    };
    let { access_token } = await json(token, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "SAQVEN-Studio",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: q.get("code"),
        client_id,
        client_secret: env[provider.toUpperCase() + "_CLIENT_SECRET"]?.trim(),
        redirect_uri,
        code_verifier: verifier,
      }).toString(),
    });
    if (!access_token) throw Error();
    stage = "profile";
    let data = await json(profile, {
      headers: {
        Authorization: "Bearer " + access_token,
        "User-Agent": "SAQVEN-Studio",
        Accept: "application/json",
      },
    });
    let sub = provider === "github" ? data.id : data.sub;
    if (!sub) throw Error();
    stage = "database";
    let user = await sql(
      env,
      "INSERT INTO accounts VALUES (?,?,?,?) ON CONFLICT(provider,sub) DO UPDATE SET name=excluded.name RETURNING id",
      crypto.randomUUID(),
      provider,
      String(sub),
      String(data.name || data.login || "Creator").slice(0, 60),
    ).first();
    await issue(req, env, user.id, headers);
    return redirect("/studio");
  } catch {
    return redirect("/studio#auth-error-" + stage);
  }
}

export { hash, set, key, cookie };
export async function issue(req, env, id, headers) {
  let sid = random();
  await sql(
    env,
    "DELETE FROM sessions WHERE expires<=? OR hash=?",
    Date.now(),
    await hash(cookie(req, key(req, "sid"))),
  ).run();
  await sql(
    env,
    "INSERT INTO sessions VALUES(?,?,?)",
    await hash(sid),
    id,
    Date.now() + 604800000,
  ).run();
  headers.append("set-cookie", set(req, "sid", sid, 604800));
}
