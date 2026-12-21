import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import { issue, hash, set, key, cookie } from "./auth.mjs";
export async function passkeys(req, env) {
  const url = new URL(req.url),
    rpID = url.hostname;
  const headers = new Headers({ "Cache-Control": "no-store" });
  const respond = (body, status = 200) =>
    Response.json(body, { status, headers });
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== env.APP_ORIGIN ||
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length") || Infinity) > 32000
  )
    return respond({}, 403);
  const stmt = (q, ...args) => env.DB.prepare(q).bind(...args);
  try {
    const { kind, response } = await req.json();
    if (!["register", "login"].includes(kind)) return respond({}, 400);
    const name = key(req, "challenge");
    if (!response) {
      const now = Date.now(),
        id = crypto.randomUUID();
      const bucket = await hash(
        "key" +
          Math.floor(now / 60000) +
          (req.headers.get("cf-connecting-ip") || "local"),
      );
      if (
        !(await stmt(
          "INSERT INTO throttles VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 WHERE count<15 RETURNING count",
          bucket,
          now + 120000,
        ).first())
      )
        return respond({}, 429);
      const options =
        kind === "register"
          ? await generateRegistrationOptions({
              rpID,
              rpName: "SAQVEN",
              userName: "Creator " + id.slice(0, 8),
              authenticatorSelection: {
                residentKey: "required",
                userVerification: "required",
              },
            })
          : await generateAuthenticationOptions({
              rpID,
              userVerification: "required",
            });
      await stmt(
        "INSERT INTO challenges VALUES(?,?,?,?)",
        id,
        options.challenge,
        kind,
        now + 180000,
      ).run();
      headers.append("Set-Cookie", set(req, "challenge", id, 180));
      return respond(options);
    }
    const row = await stmt(
      "DELETE FROM challenges WHERE id=? AND kind=? AND expires>? RETURNING challenge",
      cookie(req, name) || "",
      kind,
      Date.now(),
    ).first();
    if (!row) return respond({}, 401);
    const opts = {
      response,
      expectedChallenge: row.challenge,
      expectedOrigin: env.APP_ORIGIN,
      expectedRPID: rpID,
      requireUserVerification: true,
    };
    let account;
    if (kind === "register") {
      const result = await verifyRegistrationResponse(opts);
      if (!result.verified) return respond({}, 401);
      const c = result.registrationInfo.credential;
      account = crypto.randomUUID();
      await env.DB.batch([
        stmt(
          "INSERT INTO passkeys VALUES(?,?,?,?)",
          c.id,
          account,
          btoa(String.fromCharCode(...c.publicKey)),
          c.counter,
        ),
        stmt(
          "INSERT INTO accounts VALUES(?,'passkey',?,?)",
          account,
          c.id,
          "Creator " + account.slice(0, 6),
        ),
      ]);
    } else {
      const pk = await stmt(
        "SELECT * FROM passkeys WHERE id=?",
        response.id,
      ).first();
      if (!pk) return respond({}, 401);
      const result = await verifyAuthenticationResponse({
        ...opts,
        credential: {
          id: pk.id,
          counter: pk.counter,
          publicKey: Uint8Array.from(atob(pk.public_key), (c) =>
            c.charCodeAt(0),
          ),
        },
      });
      if (
        !result.verified ||
        !(await stmt(
          "UPDATE passkeys SET counter=? WHERE id=? AND counter=? RETURNING id",
          result.authenticationInfo.newCounter,
          pk.id,
          pk.counter,
        ).first())
      )
        return respond({}, 401);
      account = pk.account;
    }
    headers.append("Set-Cookie", set(req, "challenge", "", 0));
    await issue(req, env, account, headers);
    return respond({ ok: true });
  } catch {
    return respond({}, 400);
  }
}
