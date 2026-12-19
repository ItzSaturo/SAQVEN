function readJSON(value) {
  if (typeof value !== "string") return value;
  return JSON.parse(value.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ""));
}
export function parse(result) {
  const patch = readJSON(result.response);
  if (!patch || Array.isArray(patch) || !Object.keys(patch).length)
    throw Error("Empty response");
  for (const [k, v] of Object.entries(patch)) {
    if (
      k === "dark"
        ? typeof v !== "boolean"
        : !["title", "button", "body"].includes(k) ||
          typeof v !== "string" ||
          v.length > 1200
    )
      throw Error("Invalid change");
  }
  return { patch, tokens: result.usage?.total_tokens ?? null };
}
export async function generate(input, env, signal) {
  const { brief, title, body, button, page, kind } = input;
  const chat = input.task === "chat";
  if (chat && (typeof brief !== "string" || brief.length > 24000))
    throw Error("Invalid chat");
  if (
    !chat &&
    ![brief, title, body, button, page, kind].every(
      (x) => typeof x === "string" && x.length <= 3000,
    )
  )
    throw Error("Invalid fields");
  const messages = [
    {
      role: "system",
      content:
        "Return just one JSON object containing changed fields only. Allowed keys title, body, button (plain strings), dark (boolean). Write concise website copy for this section following the brief. Keep supplied facts. Never invent claims, addresses, prices, awards or integrations. Never output code.",
    },
    {
      role: "user",
      content: JSON.stringify({ brief, title, body, button, page, kind }),
    },
  ];
  const full = input.task === "website";
  if (full) {
    messages[0].content =
      'You are a web art director and copywriter. Return only JSON matching {"title":"hero headline","body":"hero sentence","button":"short link to second page","intro":"collection heading","lead":"second page introduction","contact":"contact section heading","style":"Editorial","items":[{"name":"offering","summary":"short teaser","detail":"expanded description"}]}. Exactly three unique items. Choose style Editorial, Modern or Technical. Each field is a nonempty string under 500 characters. Write in the requested language. Respect constraints. Avoid generic slogans. Use concrete, distinct copy across both pages. Never invent business claims, prices, dates, addresses, customer quotes or credentials. Mark examples as samples where facts are missing. Never provide markup or scripts.';
    messages[1].content = JSON.stringify({
      brief,
      kind,
      brand: input.brand,
      destination: input.destination,
    });
  }
  if (chat) {
    messages[0].content =
      'You are a website editor. Reply only with a JSON object {"answer":"short plain text","actions":[{"type":"edit","page":"home","id":"hero","fields":{"title":"New title","body":"Copy"}},{"type":"append","page":"more","title":"Section","body":"Text"}]}. Use only supplied IDs or header. Allowed fields: title, body, button, align (left/center/right), color (#rrggbb), font (Georgia/Arial/monospace), dark and hidden (boolean), pad (integer 4-160). No URLs, scripts or HTML. For character fan guides preserve the subject and write accurate profile, abilities and story notes, never business services. Do not claim images were imported. For create, rewrite all visible copy for BOTH pages including three complementary offerings, plus requested sections. Match the language. Infer a useful visual direction and write original concise copy. Never invent factual claims, credentials or prices. For edits, change only requested fields. Respect locked sections. For questions use empty actions. Never claim to publish, process payments, or create real services. Cart and motion are handled separately. For Grocery keep the supplied product names, units and ordering for the six illustrated items. Never invent prices.';
    messages[1].content = brief;
  }
  const decode = chat ? chatPlan : full ? blueprint : parse;
  let model = env.CF_MODEL?.trim();
  if (!model || model.startsWith("@cf/meta/llama-3.1-8b-instruct")) model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  if (!/^@cf\/[\w-]+\/[\w.-]+$/.test(model)) throw Error("Invalid model");
  const params = { messages, max_tokens: chat ? 1800 : full ? 1400 : 500 };
  if (env.AI) {
    const result = await env.AI.run(model, params);
    try { return decode(result) }
    catch { throw Error("MODEL_FORMAT") }
  }
  let r = await fetch(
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
      signal,
    },
  );
  if (!r.ok) throw Error("Provider unavailable");
  return decode((await r.json()).result);
}
function blueprint(result) {
  let site = readJSON(result.response);
  const exact = (o, fields) =>
    o && Object.keys(o).sort().join() == fields.split(" ").sort().join();
  const valid = (t) => typeof t === "string" && t.trim() && t.length <= 500;
  if (
    !exact(site, "title body button intro lead contact items style") ||
    !["title", "body", "button", "intro", "lead", "contact"].every((k) =>
      valid(site[k]),
    ) ||
    !["Editorial", "Modern", "Technical"].includes(site.style) ||
    !Array.isArray(site.items) ||
    site.items.length !== 3 ||
    site.items.some(
      (o) => !exact(o, "name summary detail") || !Object.values(o).every(valid),
    )
  )
    throw Error("Invalid website");
  return { site, tokens: result.usage?.total_tokens ?? null };
}

function chatPlan(result) {
  const raw = result.response;
  const plan =
    typeof raw === "string"
      ? JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""))
      : raw;
  if (
    !plan ||
    typeof plan.answer !== "string" ||
    plan.answer.length > 1000 ||
    !Array.isArray(plan.actions) ||
    plan.actions.length > 24
  )
    throw Error("Invalid reply");
  for (let op of plan.actions) {
    if (
      !["home", "more"].includes(op.page) ||
      !["edit", "append"].includes(op.type)
    )
      throw Error("Invalid operation");
    if (
      op.type === "edit" &&
      (typeof op.id !== "string" ||
        !op.fields ||
        Object.keys(op.fields).some(
          (k) =>
            ![
              "title",
              "body",
              "button",
              "align",
              "color",
              "font",
              "dark",
              "hidden",
              "pad",
            ].includes(k),
        ))
    )
      throw Error("Invalid fields");
    if (
      op.type === "append" &&
      (typeof op.title !== "string" || typeof op.body !== "string")
    )
      throw Error("Invalid section");
  }
  return { plan, tokens: result.usage?.total_tokens ?? null };
}
