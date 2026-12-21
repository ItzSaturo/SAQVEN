let sending = false,
  newIntent = false,
  requestController,
  notice = "";
function chatFeed() {
  const feed = $("feed"),
    s = current();
  let turns = p.log
    .slice(0, p.at + 1)
    .filter((x) => x.ask)
    .slice(-18);
  feed.innerHTML = `<div class="row"><b>✦ SAQVEN</b><i></i><button data-sq="start">${newIntent ? "← Cancel" : "＋ New site"}</button></div>`;
  if (newIntent || !turns.length) {
    feed.innerHTML +=
      '<h3>What do you want to build?</h3><p>Describe a site and press Enter. Later, type changes in the same chat.</p><button data-sq="idea">A grocery store called Green Basket</button><button data-sq="idea">A bakery called Flour</button><button data-sq="idea">Photography portfolio for Mira</button>';
    if (!newIntent)
      feed.innerHTML +=
        "<hr><small>OPEN PROJECT</small><h3>" +
        esc(s.header.title) +
        "</h3><p>Click the preview to edit, or ask for a change.</p>";
  } else {
    for (const x of turns)
      feed.innerHTML +=
        "<div class=bubble>" +
        esc(x.ask) +
        "</div><small>✦ " +
        esc(x.engine || "Studio") +
        "</small><p>" +
        esc(x.note) +
        "</p>";
  }
  if (!newIntent)
    feed.innerHTML +=
      '<div class=hints><button data-sq="example">Make it dark</button><button data-sq="example">Add a cart</button><button data-sq="example">Add an FAQ</button><button data-sq="publish">Deploy ↗</button></div>';
  $("progress").textContent = notice;
  $("q").placeholder = newIntent
    ? "Describe your new site…"
    : "Ask for a change or describe a new site…";
  feed.scrollTop = feed.scrollHeight;
}
function newChat() {
  newIntent = !newIntent;
  notice = "";
  tab(false);
  mobile(true);
  chatFeed();
  $("q").focus();
}
function example(el, createNew = false) {
  newIntent = createNew;
  $("q").value = el.textContent;
  sendChat();
}
function change(b, values) {
  if (!b) throw Error("I couldn’t find that section on the selected page.");
  if (b.locked)
    throw Error("This section is locked. Unlock it in Design first.");
  for (const [key, val] of Object.entries(values)) {
    if (
      !(
        b.id === "header"
          ? ["title", "color", "font"]
          : [
              "title",
              "body",
              "button",
              "link",
              "color",
              "align",
              "font",
              "dark",
              "pad",
              "hidden",
            ]
      ).includes(key)
    )
      throw Error("Unsupported field.");
    b[key] = val;
  }
}
function addSection(site, page, title, body) {
  const block = {
    ...site[page][0],
    id: uid(),
    title,
    body,
    button: "",
    link: "",
    hidden: false,
    locked: false,
    image: "",
    alt: "",
  };
  site[page].push(block);
}
function localChanges(site, text, fresh) {
  let page = fresh ? "home" : pg,
    rows = site[page],
    hero = rows.find((x) => x.id === "hero") || rows[0];
  let active = fresh ? hero : chosen(site);
  let target = /header|brand name/i.test(text)
    ? site.header
    : /hero|main button|headline/i.test(text)
      ? hero
      : active;
  let changes = [];
  if (/\brazorpay\b/i.test(text) && !/remove|disable|without/i.test(text)) {
    site.cart = true;
    site.payment = { provider: "razorpay", mode: "test", currency: /\busd|dollar/i.test(text) ? "USD" : "INR", endpoint: "/api/payment/order" };
    changes.push("configured a Razorpay checkout scaffold in test mode");
  }
  if (
    /\b(payments?|checkout|upi)\b/i.test(text) &&
    !site.cart &&
    !/remove|disable|without/i.test(text)
  ) {
    if (
      site.header.locked ||
      [...site.home, ...site.more].some(
        (b) => b.id.startsWith("item") && b.locked,
      )
    )
      throw Error("Unlock the header and product sections first.");
    site.cart = true;
    changes.push("added a basket preview. Set item prices in Design");
  }

  if (fresh && /modern|minimal/i.test(text)) site.style = "Modern";
  const all = [site.header, ...site.home, ...site.more];
  function globalStyle(fields) {
    for (let b of all) if (!b.locked) change(b, fields);
  }
  const palette = {
    red: "#a72e2b",
    blue: "#164891",
    green: "#175441",
    purple: "#60338e",
    orange: "#964118",
    pink: "#982153",
    black: "#161616",
  };
  const hue =
    text.match(/#[a-f\d]{6}\b/i)?.[0] ||
    palette[
      text
        .toLowerCase()
        .match(/\b(red|blue|green|purple|orange|pink|black)\b/)?.[1]
    ];
  if (hue && !site.mono) {
    if (/button|section|hero|header/i.test(text))
      change(target, { color: hue });
    else globalStyle({ color: hue });
    changes.push("updated the accent");
  }
  if (/\b(dark|darker|light|lighter|darken|lighten)\b/i.test(text)) {
    let dark = /dark/i.test(text);
    if (/hero|section/i.test(text)) change(target, { dark });
    else
      for (let b of [...site.home, ...site.more]) if (!b.locked) b.dark = dark;
    changes.push(dark ? "darkened the design" : "lightened the design");
  }
  if (/\b(center|centre|align left|align right)\b/i.test(text)) {
    change(target, {
      align: /left/i.test(text)
        ? "left"
        : /right/i.test(text)
          ? "right"
          : "center",
    });
    changes.push("adjusted alignment");
  }
  if (
    /\b(font|typography|serif|monospace|modern|minimal|editorial|technical)\b/i.test(
      text,
    )
  ) {
    const font = /monospace|technical/i.test(text)
      ? "monospace"
      : /georgia|editorial|(?<!sans[ -])serif/i.test(text)
        ? "Georgia"
        : "Arial";
    globalStyle({ font });
    changes.push("set the font to " + font);
  }
  if (/animat|motion/i.test(text)) {
    if (all.some((x) => x.locked))
      throw Error("Unlock sections before changing site-wide motion.");
    site.motion = !/no |without |remove|disable|stop|turn off/i.test(text);
    changes.push(site.motion ? "enabled subtle motion" : "disabled motion");
  }
  const parts = text.split(
    /\s+and\s+(?=change|set|make|rename|add|turn|use)|\n/i,
  );
  for (let part of parts) {
    const match = part.match(
      /(?:change|set|rename|make)?\s*(heading|headline|title|button(?: text)?|cta|description|paragraph|header|brand name|site name)\s+(?:to |say |reads? |is |: )?["“]?(.+?)["”.!]*$/i,
    );
    if (
      !match ||
      /^(dark|darker|lighter|light|center|red|blue|green|purple|black|pink|orange|#[a-f0-9]{6})$/i.test(
        match[2],
      ) ||
      !/(?:\bto |\bsay |\bread |\bis |["“])/i.test(part)
    )
      continue;
    let key = /button|cta/i.test(match[1])
      ? "button"
      : /paragraph|description/i.test(match[1])
        ? "body"
        : "title";
    const block = /header|brand name|site name/i.test(match[1])
      ? site.header
      : key === "button" || /hero|headline/i.test(part)
        ? hero
        : active;
    change(block, { [key]: match[2] });
    changes.push("changed " + key);
  }
  if (/\b(cart|basket)\b/i.test(text)) {
    if (
      all.some(
        (b) => b.locked && (b.id === "header" || b.id.startsWith("item")),
      )
    )
      throw Error("Unlock the header and product sections to change the cart.");
    site.cart = !/remove|without|no cart|disable/i.test(text);
    changes.push(
      site.cart
        ? "added a basket with quantity controls"
        : "removed the cart",
    );
  }
  const mail = text.match(/[\w.+-]+@[\w.-]+\.[a-z]+/i)?.[0];
  if (mail) {
    change(
      site.more.find((b) => b.id === "contact"),
      { button: "Email us", link: "mailto:" + mail },
    );
    changes.push("linked your email");
  }
  if (
    /\b(faq|frequently asked questions)\b/i.test(text) &&
    !/remove/i.test(text)
  ) {
    addSection(
      site,
      page,
      "Frequently asked questions",
      "Where can I learn more?\nOpen " +
        site.page +
        " for the full collection.\n\nHow do I get in touch?\nSee the contact section on that page.",
    );
    changes.push("added an FAQ");
  }
  if (/\babout (us|me|section)\b/i.test(text) && !/remove/i.test(text)) {
    addSection(site, page, "About " + site.header.title, hero.body);
    changes.push("added an introduction");
  }
  let hide = text.match(
    /(?:hide|remove|delete|show) (?:the )?(faq|hero|contact|about|selected section)/i,
  );
  if (hide) {
    let item = hide[1].toLowerCase(),
      block =
        item === "selected section"
          ? active
          : rows.find(
              (b) =>
                b.id === item ||
                b.title
                  .toLowerCase()
                  .startsWith(item === "faq" ? "frequently" : item),
            );
    if (block === site.header) throw Error("The header must stay visible.");
    change(block, { hidden: !/^show/i.test(hide[0]) });
    changes.push("changed section visibility");
  }
  return changes;
}
function applyAI(s, plan) {
  if (!Array.isArray(plan.actions) || plan.actions.length > 24)
    throw Error("Invalid action list.");
  for (const op of plan.actions) {
    if (!["home", "more"].includes(op.page))
      throw Error("Invalid target page.");
    if (op.type === "append") addSection(s, op.page, op.title, op.body);
    else if (op.type === "edit")
      change(
        op.id === "header" ? s.header : s[op.page].find((b) => b.id === op.id),
        op.fields,
      );
    else throw Error("Unknown change.");
  }
}
async function askAI(site, text, fresh, signal) {
  const simplify = ({ id, title, body, button, locked, hidden }) => ({
    id,
    title: title.slice(0, 120),
    body: body.slice(0, 180),
    button: button.slice(0, 60),
    locked,
    hidden,
  });
  const brief = JSON.stringify({
    instruction: text,
    category: site.character?"Character fan guide":site.kind, layout:site.layout,
    task: fresh ? "create" : "edit",
    brand: site.header.title,
    page: fresh ? "home" : pg,
    selected: fresh ? "hero" : sel,
    previous: fresh
      ? []
      : p.log
          .slice(0, p.at + 1)
          .filter((x) => x.ask)
          .slice(-4)
          .map((x) => x.ask.slice(0, 180)),
    home: site.home.slice(0, 14).map(simplify),
    more: site.more.slice(0, 14).map(simplify),
  });
  const r = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal,
    body: JSON.stringify({ task: "chat", brief }),
  });
  if(r.status===429){
    const {code}=await r.json().catch(()=>({}))
    throw Error((code==="platform"?"Studio-wide":"Account")+" daily AI limit reached. Resets at 05:30 IST.")
  }
  if (r.status === 502) {
    const {code}=await r.json().catch(()=>({}))
    throw Error(({timeout:"Workers AI timed out.",quota:"Cloudflare AI quota or rate limit reached.",model:"AI model unavailable. Check CF_MODEL.",permission:"Workers AI access denied.",database:"Account database unavailable.",format:"AI returned an invalid edit."})[code] || "Workers AI could not complete this request.")
  }
  if (!r.ok)
    throw Error(
      {
        401: "Sign in to use AI.",
        429: "Daily AI limit reached.",
        503: "Workers AI needs server configuration.",
      }[r.status] ||
        "AI did not return a usable update. Your project is unchanged.",
    );
  return r.json();
}
function verifySite(s) {
  for (const blocks of [s.home, s.more]) {
    if (!blocks.some((x) => !x.hidden))
      throw Error("Keep one visible section on each page.");
    for (const b of blocks) {
      if (b.locked) continue;
      if (b.button && !b.link)
        b.link = blocks === s.home ? "more.html" : "index.html";
      if (b.color && /^#[\da-f]{3}$/i.test(b.color))
        b.color =
          "#" +
          b.color
            .slice(1)
            .split("")
            .map((c) => c + c)
            .join("");
    }
  }
  validate(s);
  const f = files(s);
  for (let key of ["index.html", "more.html"]) {
    const html = f[key];
    if (
      !html.includes("<h1>") ||
      !html.includes('href="index.html"') ||
      !html.includes('href="more.html"')
    )
      throw Error("Page check failed.");
  }
}
async function sendChat(force = false) {
  if (sending || !p) return;
  const text = $("q").value.trim();
  if (
    /(?:github_pat_|gh[pousr]_|cfat_|bearer\s+|api[_ -]?token\s*[:=])/i.test(
      text,
    )
  ) {
    notice =
      "Keep credentials out of chat. Use Publish for provider connections.";
    chatFeed();
    return;
  }
  if (
    /^(?:please |can you |could you )?(?:deploy|publish|host|go live|connect (?:my |a )?(?:domain|github|cloudflare)|push to github)\b/i.test(
      text,
    )
  ) {
    $("q").value = "";
    publish(text);
    return;
  }
  if (/^(hi|hey|hello|namaste|help)[.!? ]*$/i.test(text)){
    notice="What would you like to build? Try “Create a cinematic fan page for Satoru Gojo” or “Make a split layout bakery site”."
    $("q").value="";chatFeed();return
  }
  if (!text) return $("q").focus();
  if (/^(undo|redo)$/i.test(text)) {
    $("q").value = "";
    return step(/^undo/i.test(text) ? -1 : 1);
  }
  if ($("mode").value === "Guided") return plan(force || newIntent);
  const action =
    /^(?:please )?(?:change|add|edit|set|remove|hide|update|replace|make (?:it|this|the|my)|rename|turn|use|center|show|give it|rewrite|can you (?:add|change|make it))/i.test(
      text,
    );
  const photoOnly=/^(?:please )?(?:import|find|fetch|insert|add|use|show)\b/i.test(text)&&!!imageQuery(text,current());
  const fresh =
    force ||
    newIntent || (!photoOnly && (
    (!action && /\b(anime|character|gojo|gojou|fan ?page|manga)\b/i.test(text) && !/^(who|why|what|how)\b/i.test(text)) ||
    /^(?:please |can you |could you )?(?:create|build|generate|design|make)\b.*\b(?:website|site|web site|webpage|landing page|portfolio|store|shop)\b/i.test(text) && !/^(?:make|design) (?:my|this|the) (?:site|website) (?:more |look |dark|light|blue|red|green|responsive|modern|minimal)/i.test(text) ||
    (p.name==="Altura Travel · Starter" && !action && !/^(?:what|how|why|who|where)\b/i.test(text)) ||
    (!action &&
      /\b(?:site|website|webpage|portfolio|landing page|shop|store|bakery|restaurant|gym|grocery|groceries|supermarket|photography|cafe)\b/i.test(
        text,
      ) &&
      !/^what|^how|^why/i.test(text))));
  let ai = $("engine").selectedIndex === 1,
    base = p.stamp;
  let site = fresh
    ? create(category(text), text, brandFrom(text))
    : clone(current());
  if (fresh) {
    site.motion = !/no animation|without animation/i.test(text);
    site.style = /technical/i.test(text)
      ? "Technical"
      : /modern|minimal/i.test(text)
        ? "Modern"
        : "Editorial";
  }
  sending = true;
  requestController = new AbortController();
  $("send").hidden = true;
  $("stop").hidden = false;
  $("q").readOnly = true;
  notice = ai ? "Drafting with Workers AI…" : "Building locally…";
  chatFeed();
  try {
    let summary = "",
      tokens;
    const layout=text.match(/\b(poster|split|magazine|classic) (?:layout|theme)\b/i)?.[1]?.toLowerCase()
    if(layout){site.layout=layout;if(!fresh && text.split(/\s+/).length<=6){ai=false;summary="Applied the "+layout+" layout."}}
    const query=imageQuery(text,site)
    if(!fresh&&(photoOnly||/^(?:add|enable|remove|disable) (?:a |the )?(?:search(?: bar)?|gallery|dark mode|theme toggle|download(?: button)?|faq)$/i.test(text)))ai=false
    if (ai) {
      const original=clone(site);
      try {
      const result = await askAI(
        site,
        text,
        fresh,
        AbortSignal.any([requestController.signal, AbortSignal.timeout(45000)]),
      );
      if (fresh && !result.plan.actions.length)
        throw Error(
          result.plan.answer ||
            "No site was returned. Please add a detail to your request.",
        );
      applyAI(site, result.plan);
      summary = result.plan.answer+(result.retried?" Recovered on retry.":"");
      tokens = result.tokens;
      verifySite(site);
      } catch (error) {
        if (!fresh || requestController.signal.aborted) throw error;
        site=original;
        ai=false;
        summary=(error.name==="TimeoutError"?"AI timed out.":error.message.slice(0,180))+" Created a local template instead. You can edit this draft or retry with AI.";
      }
    }
    let edits = localChanges(
      site,
      ai
        ? text
            .match(
              /\b(?:add |remove |no |without )?(?:shopping cart|cart|checkout|payment|razorpay|upi|animations?|motion)\b/gi,
            )
            ?.join(" ") || ""
        : text,
      fresh,
    );
    if(ai&&/\bfaq\b/i.test(text)&&!site.home.concat(site.more).some(b=>/faq|frequently asked/i.test(b.title))&&!/remove|disable/i.test(text))edits.push(...localChanges(site,"Add an FAQ",fresh))
    edits.push(...requestedFeatures(site,text))
    if(query){
      notice="Searching Wikimedia Commons for "+query+"…";chatFeed()
      edits.push(await importPhoto(site,query,requestController.signal,fresh))
    }
    if (
      !fresh &&
      !edits.length &&
      JSON.stringify(site) === JSON.stringify(current()) &&
      !summary
    )
      throw Error(
        "I couldn’t apply that locally. Try “Change the heading to Hello”, “Add an FAQ”, or use Workers AI for a custom rewrite.",
      );
    if (site.kind === "Grocery") {
      for (const block of [...site.home, ...site.more]) {
        if (block.locked || !isPhoto(block.image) || !ai) continue;
        const photo = produce.find(([key]) =>
          block.title.toLowerCase().includes(key),
        );
        if (photo) {
          block.image = photo[0] + ".jpg";
          block.alt = block.title;
        } else if (ai && block.title !== block.alt) {
          block.image = "";
          block.alt = "";
        }
      }
    }
    for(const [page,blocks] of [["home",site.home],["more",site.more]]){
      for(const b of blocks){
        if(b.locked||!b.button||!["more.html","index.html"].includes(b.link))continue
        if(/^(?:log ?in|sign ?in|sign ?up|register|book now|checkout|buy now|pay now|download|subscribe|send message)\b/i.test(b.button)){
          edits.push("replaced an unconnected action with page navigation")
          b.link=page==="home"?"more.html":"index.html"
          b.button=page==="home"?"Explore "+(site.character?"guide":site.page):"Back to home"
        }
      }
    }
    verifySite(site);
    if (requestController.signal.aborted || base !== p.stamp || D.open)
      throw Error("Request stopped. The draft remains in chat.");
    const warnings=auditSite(site,files(site))
    const note = [
      ...warnings,
      fresh
        ? "Created Home and " +
          (site.character?"Guide":site.page) +
          " for " +
          site.header.title +
          ". Review sample details."
        : "",
      summary,
      fresh && !query && (site.character||/images?|photos?/i.test(text))?"Choose a section in Design to search Wikimedia Commons or upload artwork you can use.":"",
      edits.length ? edits.join(" · ") + "." : "",
      /checkout|payment|booking|sign up|database/i.test(text)
        ? "Live transactions, accounts and backend services require separate setup."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
    const entry = {
      site,
      note,
      time: Date.now(),
      ask: text,
      engine: ai
        ? "Workers AI" + (tokens ? " · " + tokens + " tokens" : "")
        : "Local rules",
    };
    const next = fresh
      ? { id: uid(), name: site.header.title, at: 0, log: [entry] }
      : clone(p);
    if (!fresh) {
      next.log.push(entry);
      next.at = next.log.length - 1;
    }
    if (await save(next, fresh)) {
      notice = "";
      newIntent = false;
      $("q").value = "";
      coding = false;
      tab(false);
      render();
      mobile(false);
    }
  } catch (e) {
    notice = requestController.signal.aborted
      ? "Stopped. Your message is still here."
      : e.message;
  } finally {
    sending = false;
    $("send").hidden = false;
    $("stop").hidden = true;
    $("q").readOnly = false;
    chatFeed();
  }
}
