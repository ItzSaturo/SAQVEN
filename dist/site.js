const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const themes = {
  Grocery: [
    "Green Basket",
    "Shop",
    "#164939",
    "Fresh by the basket.",
    "Pick your fruit and vegetables for the week.",
    "Market picks",
    "Apples",
    "Bananas",
    "Oranges",
  ],
  Travel: [
    "Altura",
    "Trips",
    "#17483d",
    "Beyond the map.",
    "Explore the trails, peaks and glacial lakes of Patagonia.",
    "The high country",
    "Granite peaks",
    "Lakeside trails",
    "Glacier valleys",
  ],
  Restaurant: [
    "Saffron",
    "Menu",
    "#892d19",
    "At the table",
    "A seasonal kitchen built around sharing.",
    "From the kitchen",
    "Small plates",
    "From the grill",
    "Something sweet",
  ],
  Portfolio: [
    "Studio Forma",
    "Work",
    "#272270",
    "Selected work",
    "Independent design across identity, print and digital.",
    "Case studies",
    "Editorial systems",
    "Visual identities",
    "Digital experiences",
  ],
  Business: [
    "Northline",
    "Services",
    "#133b76",
    "Ideas into action.",
    "From the first conversation to a clear plan for launch.",
    "How we work",
    "Discovery",
    "Strategy",
    "Delivery",
  ],
};
const category = (s) => /\b(gojo|gojou|anime|manga|character)\b/i.test(s) ? "Business" :
  /grocer|supermarket|vegetable|fruit (shop|store|market)|produce market|sabzi/i.test(
    s,
  )
    ? "Grocery"
    : /restaurant|cafe|food|menu|bakery|baker|pastry|bread/i.test(s)
      ? "Restaurant"
      : /portfolio|designer|artist|photograph/i.test(s)
        ? "Portfolio"
        : /trip|travel|mountain|tour/i.test(s)
          ? "Travel"
          : "Business";
function create(kind, prompt, name) {
  const [brand, page, color, title, body, section, ...items] = themes[kind];
  let mono = /black and white|monochrome/i.test(prompt);
  function block(id, title, body = "", button = "", link = "") {
    return {
      id,
      title,
      body,
      button,
      link,
      color: mono ? "#000000" : color,
      font: kind === "Business" ? "Arial" : "Georgia",
      align: "left",
      pad: 48,
      locked: false,
      hidden: false,
      image: "",
      alt: "",
      dark: false,
    };
  }
  let hero = block(
    "hero",
    title,
    body,
    "View " + page.toLowerCase(),
    "more.html",
  );
  if (kind === "Travel")
    Object.assign(hero, {
      image: "andes.webp",
      alt: "Sunlit peaks above a glacial lake",
    });
  let cards = items.map((x, i) => block("item" + i, x));
  let site = {
    kind,
    page,
    mono,
    header: block("header", name || brand),
    home: [hero, block("intro", section), ...cards],
    more: [
      block("lead", page, ""),
      ...structuredClone(cards),
      block(
        "contact",
        kind === "Restaurant" ? "Hours & contact" : "Get in touch",
        "",
      ),
    ],
    prompt,
  };
  if (kind === "Grocery") makeMarket(site);
  else enrich(site, prompt);
  if (/checkout|payments?|shopping cart|online store/i.test(prompt))
    site.cart = true;
  artDirection(site,prompt);
  requestedFeatures(site,prompt);
  return site;
}
const linkOK = (s) =>
  ["", "index.html", "more.html"].includes(s) ||
  /^mailto:[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(s) ||
  /^https:\/\/[\w.-]+(?:[/?#][^\s]*)?$/i.test(s);
function validate(s) {
  if (
    !Object.hasOwn(themes, s.kind) ||
    s.page !== themes[s.kind][1] ||
    typeof s.mono !== "boolean" ||
    typeof s.prompt !== "string" ||
    s.header.id !== "header"
  )
    throw Error("Invalid site");
  for (let list of [s.home, s.more]) {
    if (!Array.isArray(list) || list.length > 60 || !list.length)
      throw Error("Invalid outline");
    let seen = new Set();
    for (let b of [s.header, ...list]) {
      if (
        typeof b.id !== "string" ||
        !/^[\w-]{1,60}$/.test(b.id) ||
        seen.has(b.id)
      )
        throw Error("Invalid section");
      seen.add(b.id);
      for (let k of [
        "title",
        "button",
        "body",
        "alt",
        "link",
        "color",
        "image",
      ])
        if (
          typeof b[k] !== "string" ||
          b[k].length > (k === "image" ? 1200000 : 3000)
        )
          throw Error("Invalid " + k);
      if (
        (b.price !== undefined &&
          (!Number.isSafeInteger(b.price) ||
            b.price < 1 ||
            b.price > 100000000)) ||
        !b.title.trim() ||
        !linkOK(b.link) ||
        !/^#[0-9a-f]{6}$/i.test(b.color) ||
        !["Arial", "Georgia", "monospace"].includes(b.font) ||
        !["left", "center", "right"].includes(b.align) ||
        !Number.isInteger(b.pad) ||
        b.pad < 4 ||
        b.pad > 160 ||
        !["dark", "hidden", "locked"].every((k) => typeof b[k] === "boolean") ||
        (!isPhoto(b.image) &&
          !["", "andes.webp"].includes(b.image) &&
          !/^data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+$/.test(b.image))
      )
        throw Error(
          "Check title, spacing, image and link. Use HTTPS, mailto or a page filename.",
        );
    }
  }
}
const baseCSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.5 Arial;color:#181c1a;background:#faf9f4;overflow-wrap:anywhere}header{display:flex;gap:24px;align-items:center;padding:19px 6%;flex-wrap:wrap}strong{font-size:27px;margin-right:auto;letter-spacing:-1px}a{color:inherit;text-decoration:none}a:hover{text-decoration:underline}main{display:grid;grid-template-columns:repeat(3,1fr)}section{grid-column:1/-1;padding:var(--p) 6%;position:relative;isolation:isolate}h1,h2,p{margin:0}h1,h2{font:normal clamp(36px,6vw,100px)/1.01 var(--f);letter-spacing:-.045em}h1{font-size:clamp(54px,9vw,150px);max-width:12em;text-wrap:balance}p{margin:18px 0;max-width:40em;font-size:clamp(16px,1.5vw,21px);white-space:pre-line}section a{display:inline-block;border-radius:40px;padding:14px 24px;background:var(--c);color:white;margin-top:12px;font-weight:bold;font-size:14px}img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:var(--pos) center;filter:brightness(var(--light));z-index:-2}.photo,.dark{color:white;background:#141917}.photo:before,.dark:before{content:'';position:absolute;inset:0;background:linear-gradient(75deg,#071714c9,transparent);z-index:-1}.dark:before{background:#030811b5}.photo a,.dark a{background:white;color:#191c18}.hero{min-height:65vh;display:flex;flex-direction:column;justify-content:end;align-items:start;padding-bottom:calc(var(--p) + 3vh)}.hero:after{content:'';order:-1}.hero small{letter-spacing:.22em;font:bold 11px Arial;margin-bottom:20px}.item{grid-column:span 1;border-top:1px solid #79797955;padding-inline:12%}.item h2{font-size:34px}.item small{display:block;margin-bottom:30px}.Restaurant{background:#fff0dc}.Restaurant .hero{justify-content:center;background-color:#802919;color:white;align-items:center;text-align:center}.Restaurant .item,.Portfolio .item{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:var(--p) 6%}.Portfolio{background:#f0efff}.Portfolio .hero{min-height:35vh}.Portfolio .item h2{font-size:6vw}.Business .hero{background-color:#ddeaff;justify-content:center}.Business h1{font-weight:bold}.mono{filter:grayscale(1)}@media(max-width:640px){.item{grid-column:1/-1;padding-inline:6%}header{gap:14px}.Portfolio .item h2{font-size:34px}.hero{min-height:58vh}h1{font-size:14vw}}`;
function files(s, preview = false) {
  validate(s);
  const css =
    baseCSS + actionCSS +
    marketCSS +
    (s.kind === "Grocery" && attribution(s).includes("Orange-Fruit-Pieces")
      ? '.Grocery .hero{--fruit:url("orange.jpg")}'
      : "") +
    "section.dark{background-color:#13191c!important}section.dark a{background:white;color:#15191b}button{border:0;border-radius:30px;padding:12px 17px;cursor:pointer;background:#202426;color:white}dialog{border:0;padding:25px;border-radius:18px;max-width:90vw}dialog::backdrop{background:#10121ab3}.addItem{margin-top:20px}dialog button{margin:4px}" +
    (s.style === "Technical"
      ? "header,section{border-bottom:1px solid #65756d55}h1{font-size:clamp(36px,6vw,92px)}section a{border-radius:2px}"
      : s.style === "Modern"
        ? "h1,h2{font-weight:700}section a{border-radius:10px}.hero{justify-content:center}"
        : "") +
    (s.motion === true
      ? "@media(prefers-reduced-motion:no-preference){@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}.hero>*:not(img){animation:rise .48s ease-out backwards}.hero p{animation-delay:.07s}.hero a{animation-delay:.13s}a{transition:transform .18s}section a:hover{transform:translateY(-3px)}}"
      : "");

  let out = {
    "style.css": css + themeCSS(s),
    "404.html":
      '<!doctype html><title>Page missing</title><a href="index.html">Return home</a>',
  };
  const credits = [...new Set([attribution(s),...[...s.home,...s.more].filter(b=>b.image && !b.hidden).map(b=>b.credit)].filter(Boolean))].join("\n");
  if (credits) out["PHOTO-CREDITS.txt"] = credits;
  const basket = s.cart === true ? "(" + setupBasket.toString() + ")()" : "";
  if (basket && !preview) out["cart.js"] = basket;
  if (s.payment?.provider === "razorpay" && !preview) out["payments.js"] = paymentRuntime(s.payment);
  const runtime="("+installActions.toString()+")()"
  if(!preview)out["interactions.js"]=runtime
  for (let key of ["home", "more"]) {
    let name = key === "home" ? "index.html" : "more.html",
      h = s.header;
    out[name] =
      `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(h.title)} · ${key === "home" ? "Home" : s.page}</title>${preview ? "<style>" + css + themeCSS(s) + "</style>" : '<link rel="stylesheet" href="style.css">'}<body class="${s.kind} ${s.mono ? "mono" : ""}"><header style="font-family:${h.font};color:${h.color}"><strong>${esc(h.title)}</strong><a href="index.html">Home</a><a href="more.html">${s.character?"Guide":s.page}</a>${basket ? '<button id="openBag">Cart (<span id="count">0</span>)</button>' : ""}</header>${actionPanel(s)}<main>` +
      s[key]
        .filter((b) => !b.hidden)
        .map((b, i) => {
          let img = b.image;
          if (img && !preview) {
            let file =
              img === "andes.webp" || isPhoto(img)
                ? img
                : key + "-" + b.id + ".webp";
            out[file] = img;
            img = file;
          }
          let tag = i ? "h2" : "h1",
            cl = b.id.startsWith("item")
              ? "item"
              : b.id === "hero"
                ? "hero"
                : "";
          const pos =
            Number.isInteger(b.position) && b.position >= 0 && b.position <= 100
              ? b.position
              : 50;
          const light =
            Number.isInteger(b.light) && b.light >= 30 && b.light <= 150
              ? b.light
              : 100;
          return `<section ${preview ? 'data-id="' + b.id + '"' : ""} class="${cl} ${img ? "photo" : ""} ${b.dark ? "dark" : ""}" style="--pos:${pos}%;--light:${light}%;--p:${b.pad}px;--c:${b.color};--f:${b.font};text-align:${b.align};align-items:${b.align === "center" ? "center" : b.align === "right" ? "end" : "start"};color:${img || b.dark || (s.kind === "Restaurant" && cl === "hero") ? "white" : b.color}">${img ? '<img src="' + img + '" alt="' + esc(b.alt) + '">' : ""}${cl === "hero" ? "<small>" + esc(s.kind === "Travel" ? "FIELD NOTES" : "INTRODUCTION") + " &nbsp; / &nbsp; " + (s.character?"CHARACTER GUIDE":s.kind.toUpperCase()) + "</small>" : cl === "item" ? "<small>0" + (i + 1) + " /</small>" : ""}<${tag}>${esc(b.title)}</${tag}>${s.features?.faq&&/faq|frequently asked/i.test(b.title)?b.body.split(/\n\n+/).map(part=>{const [question,...answer]=part.split("\n");return answer.length?'<details><summary>'+esc(question)+'</summary><p>'+esc(answer.join(' '))+'</p></details>':'<p>'+esc(part)+'</p>'}).join(""):'<p>'+esc(b.body)+'</p>'}${img&&s.features?.gallery?'<button class="sq-open">View photo</button>':""}${b.button && b.link ? '<a href="' + esc(b.link) + '">' + esc(b.button) + " &nbsp; ↗</a>" : ""}${b.price ? "<b>₹" + (b.price / 100).toFixed(2) + "</b>" : ""}${basket && cl === "item" ? '<button class="addItem" data-sku="' + b.id + '" data-price="' + (b.price || "") + '">Add to cart</button>' : ""}</section>`;
        })
        .join("\n") +
      "</main>" + actionFooter(s) +
      (preview?'<script nonce="'+sqNonce+'">'+runtime+'</script>':'<script src="interactions.js"></script>') +
      (credits
        ? '<details style="padding:20px"><summary>Photo credits</summary><p style="font-size:12px">' +
          esc(credits) +
          "</p></details>"
        : "") +
      (basket
        ? '<dialog id="bag"><button>Close</button><h2>Your cart</h2><div></div><p>' + (s.payment?.provider === "razorpay" ? "Checkout uses the site owner's configured payment endpoint." : "Shopping list only. Orders are unavailable.") + '</p><output style="display:block" aria-live=polite></output>' + (s.payment?.provider === "razorpay" ? '<button id="sq-checkout" class="prime">Checkout</button>' : '') + '</dialog>' +
          (preview
            ? '<script nonce="'+sqNonce+'">' + basket + "</script>"
            : '<script src="cart.js"></script>')
        : "") +
      (s.payment?.provider === "razorpay" ? (preview ? '<script nonce="'+sqNonce+'">' + paymentRuntime(s.payment) + '</script>' : '<script src="payments.js"></script>') : '') +
      "</body></html>";
  }
  return out;
}
