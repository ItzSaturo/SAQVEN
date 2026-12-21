// Typed, portable site documents. Only the renderer may emit executable markup.
export const MAX_PAGES = 24;
const clean = (v, n = 500) =>
  typeof v === "string" ? v.trim().slice(0, n) : "";
const hex = (v, f) =>
  typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v || "") ? v : f;
const slug = (v) =>
  clean(v, 60)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const types = [
  "hero",
  "text",
  "cards",
  "gallery",
  "faq",
  "contact",
  "products",
];
export function normalize(raw) {
  if (
    !raw ||
    !Array.isArray(raw.pages) ||
    !raw.pages.length ||
    raw.pages.length > MAX_PAGES
  )
    throw Error("Expected 1–24 pages");
  const used = new Set();
  const pages = raw.pages.map((p, i) => {
    const id = i === 0 ? "index" : slug(p.id || p.title) || "page-" + (i + 1);
    if (
      !id ||
      used.has(id) ||
      /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(id)
    )
      throw Error("Duplicate or invalid page name");
    used.add(id);
    if (
      !Array.isArray(p.sections) ||
      !p.sections.length ||
      p.sections.length > 14
    )
      throw Error("Expected 1–14 sections per page");
    return {
      id,
      title: clean(p.title, 70) || "Page",
      sections: p.sections.map((s, j) => ({
        id: "s" + j,
        type: types.includes(s.type) ? s.type : "text",
        title: clean(s.title, 160),
        body: clean(s.body, 1800),
        button: clean(s.button, 60),
        target: slug(s.target),
        image:
          typeof s.image === "string" &&
          /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
            s.image,
          ) &&
          s.image.length <= 350000
            ? s.image
            : "",
        credit: clean(s.credit, 800),
        align: s.align === "center" ? "center" : "left",
        items: Array.isArray(s.items)
          ? s.items
              .slice(0, 12)
              .map((x) => ({
                title: clean(x.title, 100),
                body: clean(x.body, 500),
                price:
                  Number.isFinite(x.price) && x.price >= 0 && x.price <= 1e6
                    ? x.price
                    : null,
              }))
          : [],
        email:
          typeof s.email === "string" &&
          s.email.length < 255 &&
          /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(s.email || "")
            ? s.email
            : "",
        layout: ["split", "stack", "wide"].includes(s.layout)
          ? s.layout
          : "stack",
      })),
    };
  });
  return {
    name: clean(raw.name, 100) || "Untitled",
    description: clean(raw.description, 300),
    theme: {
      bg: hex(raw.theme?.bg, "#f7f5ee"),
      fg: hex(raw.theme?.fg, "#17241f"),
      accent: hex(raw.theme?.accent, "#355b47"),
      font: raw.theme?.font === "serif" ? "serif" : "sans",
      motion: raw.theme?.motion !== false,
    },
    pages,
  };
}
export function localPlan(prompt, count = 3) {
  const name =
    clean(
      prompt.replace(
        /^(?:please\s+)?(?:create|build|make|design)\s+(?:me\s+)?(?:a\s+|an\s+)?/i,
        "",
      ),
      78,
    ) || "New website";
  const store = /shop|store|grocery|products/i.test(prompt),
    portfolio = /portfolio|photograph|gallery/i.test(prompt);
  const labels = [
    "Home",
    store ? "Shop" : portfolio ? "Gallery" : "About",
    store ? "About" : portfolio ? "About" : "Services",
    "Contact",
    "FAQ",
    "Resources",
    "News",
    "Projects",
    "Team",
    "Journal",
  ];
  while (labels.length < count) labels.push("Page " + (labels.length + 1));
  const pages = labels
    .slice(0, count)
    .map((title, i) => ({
      id: i ? slug(title) : "index",
      title,
      sections: [
        {
          type:
            i === 0
              ? "hero"
              : title === "Shop"
                ? "products"
                : title === "Gallery"
                  ? "gallery"
                  : title === "Contact"
                    ? "contact"
                    : title === "FAQ"
                      ? "faq"
                      : "text",
          title: i === 0 ? name : title,
          body: "Add your published content here.",
          button: i === 0 && count > 1 ? "Explore" : "",
          target: i === 0 && count > 1 ? slug(labels[1]) : "",
          items: [],
        },
      ],
    }));
  return normalize({
    name,
    description: "Local editable outline",
    theme: {},
    pages,
  });
}
export const css = (site) =>
  `*{box-sizing:border-box}body{margin:0;overflow-wrap:anywhere;background:${site.theme.bg};color:${site.theme.fg};font:16px/1.65 ${site.theme.font === "serif" ? "Georgia,serif" : "system-ui,sans-serif"}}a{color:inherit}header{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:22px 6%;border-bottom:1px solid currentColor;flex-wrap:wrap}nav{display:flex;gap:18px;flex-wrap:wrap}nav a{text-decoration:none}section{padding:clamp(32px,7vw,92px) 6%;border-bottom:1px solid color-mix(in srgb,currentColor 18%,transparent)}.hero{min-height:62vh;display:grid;align-content:center}.split{display:grid;grid-template-columns:1fr 1fr;gap:4vw;align-items:center}.wide img{width:100%;max-height:65vh;object-fit:cover}.center{text-align:center}h1,h2{line-height:1.05;letter-spacing:-.045em;margin:0 0 18px}h1{font-size:clamp(40px,7vw,100px)}h2{font-size:clamp(28px,4vw,55px)}p{max-width:70ch;white-space:pre-wrap}img{max-width:100%;height:auto;border-radius:8px}.action,button{display:inline-block;background:${site.theme.accent};color:white;padding:12px 20px;border:0;border-radius:6px;font:inherit;text-decoration:none;cursor:pointer}.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:20px;margin:30px 0}.cards article,details{padding:20px;border:1px solid currentColor;border-radius:8px}label,input,textarea{display:block;width:100%;max-width:480px}input,textarea{font:inherit;margin:5px 0 16px;padding:10px;border:1px solid currentColor;border-radius:4px}footer{padding:24px 6%}button:focus-visible,a:focus-visible{outline:3px solid currentColor;outline-offset:4px} @media(max-width:700px){.split{grid-template-columns:1fr}} ${site.theme.motion ? "@media(prefers-reduced-motion:no-preference){section{animation:arrive .55s ease both}@keyframes arrive{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}}" : ""}`;
export const runtime = `document.addEventListener("click",e=>{const b=e.target.closest("[data-add]");if(!b)return;const out=b.closest("section").querySelector("[data-cart]");const n=Number(out.dataset.count||0)+1;out.dataset.count=n;out.textContent=n+" item(s) selected — checkout is not connected."});`;
const bridge = `document.addEventListener("click",e=>{const a=e.target.closest("a"),s=e.target.closest("[data-section]");if(a){e.preventDefault();parent.postMessage({sq:true,page:a.getAttribute("href")},"*");return}if(e.target.closest("button,summary,details,input,textarea"))return;if(s)parent.postMessage({sq:true,section:s.dataset.section},"*")});`;
export const previewCode = runtime + bridge;
export function html(site, page, preview = false) {
  const nav = site.pages
    .map(
      (p) =>
        `<a href="${p.id}.html" ${p.id === page.id ? 'aria-current="page"' : ""}>${esc(p.title)}</a>`,
    )
    .join("");
  const sections = page.sections
    .map((s) => {
      const head = s === page.sections[0] ? "h1" : "h2";
      let body = `<div><${head}>${esc(s.title)}</${head}><p>${esc(s.body)}</p>`;
      if (s.button && site.pages.some((p) => p.id === s.target))
        body += `<a class="action" href="${s.target}.html">${esc(s.button)}</a>`;
      if (s.type === "faq")
        body += s.items
          .map(
            (x) =>
              `<details><summary>${esc(x.title)}</summary><p>${esc(x.body)}</p></details>`,
          )
          .join("");
      else if (s.items.length)
        body += `<div class="cards">${s.items.map((x) => `<article><h3>${esc(x.title)}</h3><p>${esc(x.body)}</p>${s.type === "products" ? `<button data-add type="button">Add to list</button>` : ""}</article>`).join("")}</div>`;
      if (s.type === "products")
        body +=
          '<p data-cart role="status">No items selected. Checkout is not connected.</p>';
      if (s.type === "contact")
        body += s.email
          ? `<a class="action" href="mailto:${esc(s.email)}">Open email app</a>`
          : "<p>Contact address has not been configured.</p>";
      body +=
        "</div>" +
        (s.image
          ? `<figure><img src="${s.image}" alt="${esc(s.title)}"><figcaption>${esc(s.credit)}</figcaption></figure>`
          : "");
      return `<section data-section="${s.id}" class="${s.type} ${s.layout} ${s.align}">${body}</section>`;
    })
    .join("");
  // Preview runs in an opaque-origin iframe, with no external connections.
  const policy = preview
    ? "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'\">"
    : "";

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(page.title)} · ${esc(site.name)}</title><meta name="description" content="${esc(site.description)}">${policy}${preview ? "<style>" + css(site) + "</style>" : '<link rel="stylesheet" href="style.css">'}</head><body><header><strong>${esc(site.name)}</strong><nav aria-label="Main navigation">${nav}</nav></header><main>${sections}</main><footer>${esc(site.name)}</footer>${preview ? "<script>" + runtime + bridge + "</script>" : '<script src="interactions.js" defer></script>'}</body></html>`;
}
export function files(site) {
  const data = { "style.css": css(site), "interactions.js": runtime };
  for (const p of site.pages) data[p.id + ".html"] = html(site, p);
  return data;
}
export function audit(site) {
  const issues = [];
  const light = (c) =>
    [1, 3, 5]
      .map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
      .reduce((v, x, i) => v + x * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  if (contrast(light(site.theme.bg), light(site.theme.fg)) < 4.5)
    issues.push("Body text contrast below 4.5:1.");
  if (contrast(light(site.theme.accent), 1) < 4.5)
    issues.push("Button text contrast below 4.5:1.");
  for (const p of site.pages)
    for (const s of p.sections) {
      if (
        s.body === "Add your published content here." ||
        s.body === "Add content here."
      )
        issues.push(p.title + ": replace placeholder text");
      if (!s.title) issues.push(p.title + ": section missing a heading");
      if (s.button && !site.pages.some((x) => x.id === s.target))
        issues.push(p.title + ": link target missing — " + s.button);
      if (s.type === "contact" && !s.email)
        issues.push(p.title + ": contact email not set");
      if (s.type === "products")
        issues.push(p.title + ": shopping list only; checkout not connected");
      if (s.image && !s.credit) issues.push(p.title + ": confirm image rights");
    }
  return issues;
}
