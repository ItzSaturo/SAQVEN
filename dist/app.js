const sqNonce =
  document.currentScript.nonce || crypto.randomUUID().replaceAll("-", "");
document.addEventListener("click", (event) => {
  const b = event.target.closest("button[data-sq],a[data-sq],strong[data-sq]");
  if (!b || b.disabled) return;
  switch (b.dataset.sq) {
    case "home": {
      location.assign("/");
      break;
    }
    case "plans": {
      plans();
      break;
    }
    case "profile": {
      profile();
      break;
    }
    case "undo": {
      step(-1);
      break;
    }
    case "redo": {
      step(1);
      break;
    }
    case "versions": {
      versions();
      break;
    }
    case "export": {
      pack();
      break;
    }
    case "publish": {
      publish();
      break;
    }
    case "chat": {
      tab(false);
      break;
    }
    case "new": {
      newIntent = false;
      newChat();
      break;
    }
    case "design": {
      tab(true);
      break;
    }
    case "close-mobile": {
      mobile(false);
      break;
    }
    case "send": {
      sendChat();
      break;
    }
    case "stop": {
      requestController.abort();
      break;
    }
    case "open-mobile": {
      mobile(true);
      break;
    }
    case "preview": {
      view(false);
      break;
    }
    case "pick": {
      picking = !picking;
      view(false);
      break;
    }
    case "source": {
      view(true);
      break;
    }
    case "reset": {
      render();
      break;
    }
    case "fullscreen": {
      document.fullscreenElement
        ? document.exitFullscreen()
        : $("work").requestFullscreen();
      break;
    }
    case "close": {
      D.close();
      break;
    }
    case "start": {
      newChat();
      break;
    }
    case "idea": {
      example(b, true);
      break;
    }
    case "example": {
      example(b);
      break;
    }
    case "restore": {
      const index = Number(b.dataset.index);
      if (Number.isInteger(index) && p.log[index])
        review(p.log[index].site, "Restore v" + (index + 1));
      break;
    }
  }
});
const clone = structuredClone,
  uid = () => crypto.randomUUID(),
  frame = document.querySelector("iframe"),
  D = $("modal");
let picking = true;
let db,
  p,
  pg = "home",
  sel = "hero",
  coding = false,
  editing = false,
  job;
const current = () => p.log[p.at].site,
  list = (s = current()) => [s.header, ...s[pg]],
  chosen = (s) => list(s).find((b) => b.id === sel) || s[pg][0];
function dialog(title, html) {
  D.innerHTML =
    '<button style="float:right" aria-label="Close dialog" data-sq="close">×</button><small>SAQVEN &nbsp; / &nbsp; STUDIO 02</small><h3 id=dialogTitle>' +
    esc(title) +
    "</h3>" +
    html;
  D.setAttribute("aria-labelledby", "dialogTitle");
  if (!D.open) D.showModal();
  D.scrollTop = 0;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
    D.animate(
      [
        { opacity: 0, transform: "translateY(9px) scale(.985)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 185, easing: "ease-out" },
    );
}
function fail(e) {
  dialog("Could not complete", esc(e.message || e));
}
onunhandledrejection = (e) => fail(e.reason);
function store(op) {
  return new Promise((ok, no) => {
    let tx = db.transaction("projects", "readwrite"),
      req = op(tx.objectStore("projects"));
    tx.oncomplete = () => ok(req.result);
    tx.onabort = () =>
      no(
        Error(
          "Storage failed or a newer revision exists. Reopen Projects or save your draft as a copy.",
        ),
      );
  });
}
async function save(next, fresh = false) {
  let id = p?.id,
    stamp = p?.stamp;
  next.stamp = uid();
  try {
    await store((t) => {
      let r = t.get(next.id);
      r.onsuccess = () => {
        if (fresh ? r.result : r.result?.stamp !== stamp || id !== next.id)
          t.transaction.abort();
        else t.put(next);
      };
      return r;
    });
  } catch (e) {
    dialog(
      "Save interrupted",
      "Quota exceeded or another tab updated this project. <button id=rescue>Download recovery backup</button>",
    );
    $("rescue").onclick = () => download("recovery.json", JSON.stringify(next));
    return false;
  }
  openProject(next, fresh);
  if (!fresh || next.name !== "Altura Travel · Starter") chime();
  return true;
}
function openProject(x, reset = true) {
  p = x;
  if (reset) {
    newIntent = false;
    notice = "";
  }
  localStorage.last = p.id;
  D.close();
  if (reset) {
    pg = "home";
    sel = "hero";
    coding = false;
    tab(false);
    $("q").value = "";
  }
  render();
  if (location.hash === "#new" || location.hash === "#login") {
    let login = location.hash === "#login";
    history.replaceState(null, "", "/studio");
    if (login) profile();
    else {
      $("q").value = sessionStorage.getItem("saqven-brief") || "";
      sessionStorage.removeItem("saqven-brief");
      queueMicrotask(() => sendChat(true));
    }
  }
}
function start(site, name, usage = "") {
  validate(site);
  return save(
    {
      id: uid(),
      name,
      at: 0,
      log: [{ site, time: Date.now(), note: "Created project" + usage }],
    },
    true,
  );
}
function commit(site, note, base = p.stamp) {
  if (base !== p.stamp) throw Error("Revision changed. Review again.");
  validate(site);
  let next = clone(p);
  next.log.push({ site, note, time: Date.now() });
  next.at = next.log.length - 1;
  return save(next);
}
function step(n) {
  let x = clone(p);
  x.at += n;
  if (x.log[x.at]) save(x);
}
async function projects() {
  let all = await store((t) => t.getAll());
  dialog(
    "Projects",
    '<button class=prime id=newp>+ New project</button><button id=dupe>Duplicate</button><button id=rename>Rename</button><button id=backup>Backup</button><button id=del>Delete</button><label>Import backup<input type=file id=import accept=".json"></label><input id=search placeholder="Find a project"><div id=results></div>',
  );
  $("newp").onclick = () => {
    D.close();
    newIntent = false;
    newChat();
  };
  $("dupe").onclick = () =>
    save({ ...clone(p), name: p.name + " copy", id: uid() }, true);
  $("rename").onclick = async () => {
    let name = (await question("Rename project", p.name, "Save"))?.trim();
    if (name) save({ ...p, name });
  };
  $("backup").onclick = () => download("saqven.json", JSON.stringify(p));
  $("del").onclick = async () => {
    if (all.length === 1)
      return dialog(
        "Keep one project",
        "Create another project before deleting this one.",
      );
    if (
      await question("Delete " + p.name + " and all versions?", null, "Delete")
    ) {
      await store((t) => t.delete(p.id));
      for (let k of Object.keys(localStorage))
        if (k.startsWith("copy:" + p.id + ":")) localStorage.removeItem(k);
      openProject(all.find((x) => x.id !== p.id));
    }
  };
  $("import").onchange = async (e) => {
    let f = e.target.files[0];
    if (f.size > 25000000) throw Error("Backup exceeds 25 MB");
    let x = JSON.parse(await f.text());
    if (
      !Array.isArray(x.log) ||
      !Number.isInteger(x.at) ||
      !x.log[x.at] ||
      typeof x.name !== "string"
    )
      throw Error("Invalid backup");
    x.log.forEach((r) => {
      validate(r.site);
      if (typeof r.note !== "string" || !Number.isFinite(r.time))
        throw Error("Invalid history");
    });
    save({ ...x, id: uid() }, true);
  };
  ($("search").oninput = () => {
    $("results").replaceChildren();
    for (let x of all)
      if (x.name.toLowerCase().includes($("search").value.toLowerCase())) {
        let b = document.createElement("button");
        b.textContent = x.name + " · v" + (x.at + 1);
        b.onclick = () => openProject(x);
        $("results").append(b);
      }
  })();
}
$("projects").onclick = projects;
function versions() {
  dialog(
    "Version history",
    p.log
      .map(
        (x, i) =>
          `<p>v${i + 1} · ${new Date(x.time).toLocaleString()}<br>${esc(x.note)} <button data-sq="restore" data-index="${i}">Compare & restore</button></p>`,
      )
      .reverse()
      .join(""),
  );
}
function mobile(v) {
  document.body.classList.toggle("studio", v);
}
function tab(v) {
  editing = v;
  $("chat").hidden = v;
  $("edit").hidden = !v;
  $("assistant").classList.toggle("on", !v);
  $("design").classList.toggle("on", v);
  if (v) inspect();
}
function view(v) {
  coding = v;
  render();
}
function resize() {
  let a = $("stage"),
    w = +$("device").value || a.clientWidth - 36,
    r = Math.min(1, (a.clientWidth - (innerWidth > 800 ? 36 : 10)) / w);
  frame.style.cssText =
    "width:" + w + "px;height:" + 100 / r + "%;transform:scale(" + r + ")";
}
new ResizeObserver(resize).observe($("stage"));
$("device").onchange = resize;
function navigate(v) {
  pg = v;
  sel = current()[pg][0].id;
  render();
}
$("page").onchange = (e) => navigate(e.target.value);
onmessage = (e) => {
  if (
    e.source === frame.contentWindow &&
    e.data?.pageDownload &&
    current().features?.download
  ) {
    return download(
      "page.txt",
      current()
        [pg].filter((b) => !b.hidden)
        .map((b) => b.title + "\n" + b.body)
        .join("\n\n"),
    );
  }
  if (
    e.source === frame.contentWindow &&
    typeof e.data === "string" &&
    /^(https:|mailto:)/.test(e.data) &&
    current()[pg].some((b) => b.link === e.data) &&
    linkOK(e.data)
  ) {
    return dialog(
      "External destination",
      '<p>Check the destination before opening.</p><a target="_blank" rel="noopener noreferrer" href="' +
        esc(e.data) +
        '">' +
        esc(e.data) +
        "</a>",
    );
  }
  if (
    e.source === frame.contentWindow &&
    picking &&
    e.data?.select &&
    list().some((b) => b.id === e.data.select)
  ) {
    if (!editing || sel !== e.data.select) {
      sel = e.data.select;
      tab(true);
    }
    mobile(true);
    let field = $("fields").elements.namedItem(e.data.key) || $("lock");
    field.scrollIntoView({ block: "center" });
    field.focus();
    if (field.type === "text" || field.tagName === "TEXTAREA") field.select();
    return;
  }
  if (
    e.source === frame.contentWindow &&
    ["index.html", "more.html"].includes(e.data)
  )
    navigate(e.data === "index.html" ? "home" : "more");
};
function render() {
  let s = current();
  $("projects").textContent = p.name + " ⌄";
  $("status").textContent = "Saved · v" + (p.at + 1);
  $("page").innerHTML =
    "<option value=home>Home</option><option value=more>" +
    s.page +
    "</option>";
  $("page").value = pg;
  chatFeed();
  $("stage").hidden = coding;
  $("code").hidden = !coding;
  $("cv").classList.toggle("on", coding);
  $("pv").classList.toggle("on", !coding);
  $("pick").textContent = picking ? "Edit on" : "Test links";
  $("pick").title =
    "Turn Edit off to follow page links. Turn Edit on to edit them.";
  $("pick").classList.toggle("on", picking);
  if (coding) source();
  else
    frame.srcdoc =
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: ' +
      location.origin +
      "; connect-src 'self'; style-src 'unsafe-inline'; script-src 'nonce-" +
      sqNonce +
      '\'"><script nonce="' +
      sqNonce +
      '">const pick=' +
      picking +
      ';onmessage=e=>{if(e.source!==parent)return;let {id,key,value}=e.data;let section=id==="header"?document.querySelector("header"):Array.from(document.querySelectorAll("section")).find(x=>x.dataset.id===id);if(!section)return;if(key==="position"||key==="light")section.style.setProperty(key==="light"?"--light":"--pos",Number(value)+"%");if(["title","body","button"].includes(key)){let node=section.querySelector(key==="title"?"strong,h1,h2":key==="body"?"p":"a");if(node)node.textContent=value}};onclick=e=>{if(e.target.closest("button,dialog,summary,input,textarea"))return;let a=e.target.closest("a"),b=e.target.closest("section,header");if(a)e.preventDefault();if(a&&(!pick||a.closest("header")))return parent.postMessage(a.getAttribute("href"),"*");if(b&&pick)parent.postMessage({select:b.dataset.id||"header",key:a?"button":e.target.tagName==="P"?"body":e.target.closest("h1,h2,strong,small")?"title":b.querySelector("img")?"image":"title"},"*")}</script>' +
      (picking
        ? "<style>section,header strong{cursor:pointer}section:hover,header strong:hover,h1:hover,h2:hover,p:hover,section a:hover{outline:2px solid #599afc;outline-offset:-2px}</style>"
        : "") +
      files(s, true)[pg === "home" ? "index.html" : "more.html"];
  if (editing) inspect();
}
function suggest(b) {
  $("q").value = b.textContent;
  $("q").focus();
}
function inspect() {
  let s = current(),
    b = chosen(s),
    head = b === s.header;
  sel = b.id;
  $("edit").innerHTML =
    "<small>PAGE OUTLINE</small><div id=outline></div><hr><button id=lock>" +
    (b.locked ? "Unlock" : "Lock") +
    "</button><form id=fields></form>";
  for (let x of list()) {
    let a = document.createElement("button");
    a.textContent =
      (x.locked ? "🔒 " : "") +
      (x.hidden ? "Hidden · " : "") +
      (x === s.header
        ? "Header"
        : x.id === "hero"
          ? "Hero"
          : x.title.slice(0, 18));
    a.className = x === b ? "on" : "";
    a.onclick = () => {
      sel = x.id;
      inspect();
    };
    $("outline").append(a);
  }
  function change(label, fn) {
    let x = clone(s);
    fn(chosen(x), x[pg]);
    commit(x, label + " · " + b.title);
  }
  $("lock").onclick = () =>
    change(b.locked ? "Unlocked" : "Locked", (a) => (a.locked = !a.locked));
  if (b.locked) return;
  let keys = head
    ? ["title", "color", "font"]
    : [
        "title",
        "body",
        "button",
        "link",
        "color",
        "font",
        "align",
        "pad",
        "alt",
      ];
  $("fields").innerHTML =
    keys
      .map(
        (k) =>
          "<label>" +
          ({
            pad: "Padding (4–160)",
            link: "Link · more.html, index.html, HTTPS or mailto",
            alt: "Image description",
          }[k] || k.toUpperCase()) +
          (["font", "align"].includes(k)
            ? "<select name=" +
              k +
              ">" +
              (k === "font"
                ? ["Georgia", "Arial", "monospace"]
                : ["left", "center", "right"]
              )
                .map(
                  (u) =>
                    "<option " +
                    (u === b[k] ? "selected" : "") +
                    ">" +
                    u +
                    "</option>",
                )
                .join("") +
              "</select>"
            : k === "body"
              ? "<textarea name=body>" + esc(b.body) + "</textarea>"
              : "<input name=" +
                k +
                " type=" +
                (k === "color" ? "color" : k === "pad" ? "number" : "text") +
                ' value="' +
                esc(b[k]) +
                '">') +
          "</label>",
      )
      .join("") +
    (head
      ? ""
      : '<label>Replace photo<input name=image id=image type=file accept="image/png,image/jpeg,image/webp"></label>') +
    "<button class=prime>Save changes</button><button type=button data-sq=reset>Reset</button>";
  if (!head && b.id.startsWith("item")) {
    const label = document.createElement("label");
    label.textContent = "Price in INR per listed unit (optional)";
    label.innerHTML +=
      '<input type=number name=price step=0.01 min=0.01 max=1000000 value="' +
      (b.price ? (b.price / 100).toFixed(2) : "") +
      '">';
    $("fields").prepend(label);
  }
  if (!head) {
    const library = document.createElement("label");
    library.innerHTML =
      'Produce photo<select name=photo><option value="">Keep existing</option>' +
      produce
        .map(
          ([id, title]) =>
            '<option value="' + id + '.jpg">' + title + "</option>",
        )
        .join("") +
      "</select>";
    $("image").parentNode.before(library);
  }
  const finder = head ? null : photoSearch(b, s);
  if (finder) $("image").parentNode.after(finder);
  if (!head && b.image) {
    $("fields")
      .querySelector("button")
      .insertAdjacentHTML(
        "beforebegin",
        "<label>Photo position<input type=range name=position min=0 max=100></label><label>Brightness<input type=range name=light min=30 max=150></label>",
      );
    for (let key of ["position", "light"]) {
      $("fields").elements[key].value = b[key] ?? (key === "light" ? 100 : 50);
    }
  }
  $("fields").oninput = (e) => {
    if (
      ["title", "body", "button", "position", "light"].includes(e.target.name)
    )
      frame.contentWindow.postMessage(
        { id: b.id, key: e.target.name, value: e.target.value },
        "*",
      );
  };
  let base = p.stamp;
  $("fields").onsubmit = async (e) => {
    e.preventDefault();
    let x = clone(s),
      a = chosen(x),
      data = new FormData(e.target);
    for (let k of keys) a[k] = k === "pad" ? +data.get(k) : data.get(k);
    if (data.has("price")) {
      if (data.get("price"))
        a.price = Math.round(Number(data.get("price")) * 100);
      else delete a.price;
    }
    if (data.has("position")) {
      a.position = Number(data.get("position"));
      a.light = Number(data.get("light"));
    }
    if (data.get("photo") && isPhoto(data.get("photo"))) {
      delete a.credit;
      a.image = data.get("photo");
      a.alt = produce.find(([k]) => k + ".jpg" === a.image)[1];
    }
    const upload = $("image")?.files[0];
    const selected = finder?.selection;
    let f = upload || selected?.file;
    if (f) {
      if (f.size > 4000000 || !/^image\/(png|jpeg|webp)$/.test(f.type))
        throw Error("Use PNG, JPEG or WebP under 4 MB");
      let im = await createImageBitmap(f);
      if (im.width * im.height > 16000000) throw Error("Image exceeds 16 MP");
      let c = document.createElement("canvas"),
        r = Math.min(1, 1400 / im.width);
      c.width = im.width * r;
      c.height = im.height * r;
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      a.image = c.toDataURL("image/webp", 0.8);
      im.close();
      delete a.credit;
      if (!upload && selected) {
        a.credit = selected.credit;
        a.alt = selected.title;
      }
    }
    if (b.id.startsWith("item")) {
      const twin = x[pg === "home" ? "more" : "home"].find(
        (other) => other.id === b.id,
      );
      if (twin) {
        for (const k of [
          "price",
          ...(x.kind === "Grocery"
            ? ["title", "body", "image", "alt", "credit"]
            : []),
        ])
          if (a[k] !== b[k]) {
            if (twin.locked)
              throw Error(
                "The matching product is locked on the other page. Unlock it before editing.",
              );
            if (a[k] === undefined) delete twin[k];
            else twin[k] = a[k];
          }
      }
    }
    if (a.button && !a.link)
      throw Error(
        "Give the button an HTTPS link, mailto address, index.html or more.html.",
      );
    await commit(x, "Edited " + b.title, base);
  };
  if (!head)
    for (let action of [
      "↑",
      "↓",
      "Duplicate",
      "Add",
      "Hide / show",
      "Clear photo",
      "Delete",
    ]) {
      let el = document.createElement("button");
      el.textContent = action;
      el.onclick = () =>
        change(action, (a, l) => {
          let i = l.indexOf(a),
            j = i + (action === "↑" ? -1 : 1);
          if (action === "↑" || action === "↓") {
            if (l[j] && !l[j].locked) [l[i], l[j]] = [l[j], l[i]];
          } else if (action === "Delete") l.splice(i, 1);
          else if (action === "Clear photo") a.image = "";
          else if (action === "Hide / show") a.hidden = !a.hidden;
          else
            l.splice(i + 1, 0, {
              ...clone(a),
              id: uid(),
              ...(action === "Add"
                ? { title: "New section", body: "", button: "", image: "" }
                : {}),
            });
        });
      $("edit").append(el);
    }
}
function review(s, note, base = p.stamp) {
  validate(s);
  let changes = [];
  for (let page of ["home", "more"]) {
    let before = current()[page],
      after = s[page];
    if (page === "home") {
      before = [current().header, ...before];
      after = [s.header, ...after];
    }
    for (let b of after) {
      let old = before.find((x) => x.id === b.id);
      if (!old) changes.push("Added " + b.title);
      else
        for (let k of Object.keys(b))
          if (old[k] !== b[k])
            changes.push(
              page +
                " / " +
                b.id +
                " / " +
                k +
                " · " +
                (k === "image" ? "Photo replaced" : old[k] + " → " + b[k]),
            );
    }
    for (let b of before)
      if (!after.some((x) => x.id === b.id)) changes.push("Removed " + b.title);
    if (before.map((b) => b.id).join() != after.map((b) => b.id).join())
      changes.push(page + " outline changed");
  }
  dialog(
    "Review changes",
    changes.map((c) => "<p>" + esc(c) + "</p>").join("") +
      (changes.length
        ? "<button id=accept class=prime>Accept changes</button>"
        : "No difference") +
      '<button data-sq="close">Discard</button>',
  );
  if ($("accept"))
    $("accept").onclick = async () => {
      if (await commit(s, note, base)) {
        $("q").value = "";
        mobile(false);
      }
    };
}
function plan(fresh = false) {
  if (
    !fresh &&
    !/^(edit|change|update|remove|add|replace|center|darken|lighten|make (the|this|my) (hero|button|header|heading|title|background))/i.test(
      $("q").value.trim(),
    ) &&
    /\b(site|website|landing page|portfolio|webpage|web site|bakery|restaurant|gym|cafe)\b/i.test(
      $("q").value,
    )
  )
    fresh = true;
  let raw = $("q").value.trim(),
    mode = $("mode").value;
  if (!fresh && !raw) return $("q").focus();
  dialog(
    fresh ? "Create a website" : "Plan this edit",
    '<label>Original request<textarea id=raw maxlength=2000 placeholder="Make a travel website for Altura with mountain trips.">' +
      esc(raw) +
      "</textarea></label><div id=options></div><details open><summary>" +
      mode +
      " · Editable brief</summary><textarea id=brief maxlength=3000></textarea></details><p><span id=reason></span> Review draft claims and add contact details before publishing.</p><button id=regen>Regenerate brief</button><button class=prime id=go>" +
      (fresh ? "Generate site" : "Compare changes") +
      "</button><p id=guidedProgress role=status></p>",
  );
  let base = p.stamp;
  function enhance() {
    let r = $("raw").value,
      k = category(r),
      n = brandFrom(r);
    $("options").innerHTML = fresh
      ? "<label>Layout<select id=kind>" +
        Object.keys(themes)
          .map(
            (t) =>
              "<option " + (t === k ? "selected" : "") + ">" + t + "</option>",
          )
          .join("") +
        '</select></label><label>Brand name<input id=brand maxlength=100 value="' +
        esc(n) +
        '" placeholder="' +
        themes[k][0] +
        ' (sample)"></label>'
      : "";
    if (mode === "Guided")
      $("options").insertAdjacentHTML(
        "beforeend",
        '<label>Desired action (optional, skip for default)<input id=goal placeholder="Explore trips"></label>',
      );
    function update() {
      let kind = $("kind")?.value;
      $("brief").value =
        r +
        (mode === "Exact"
          ? ""
          : fresh
            ? "\nResponsive " +
              kind +
              " layout for visitors. Home + " +
              themes[kind][1] +
              ". Start with one specific promise. Introduce three distinct " +
              {
                Travel: "itineraries",
                Restaurant: "menu highlights",
                Grocery: "produce items",
                Business: "services",
                Portfolio: "projects",
              }[kind] +
              ". Expand them on the second page. Keep contact details editable and mark sample content."
            : "\nEdit " +
              pg +
              " / " +
              chosen(current()).id +
              " only unless another section is named. Preserve locks.");
    }
    if (fresh) {
      $("options").insertAdjacentHTML(
        "beforeend",
        "<label>Art direction<select id=look><option>Auto</option><option>Editorial</option><option>Modern</option><option>Technical</option></select></label><label>Motion<select id=motion><option>Subtle</option><option>Off</option></select></label>",
      );
      if (/no (motion|animations?)|without animations?/i.test(r))
        $("motion").value = "Off";
      $("kind").onchange = update;
    }
    update();
  }
  $("raw").oninput = enhance;
  $("regen").onclick = enhance;
  enhance();
  $("reason").textContent =
    $("engine").selectedIndex === 1
      ? "Workers AI will draft the copy. "
      : account.ai && !account.local && !account.user
        ? "Local draft. Sign in for AI. "
        : "Local draft using built-in writing rules. ";
  let cancel = () => job?.abort();
  D.oncancel = cancel;
  $("go").onclick = async () => {
    let r = $("raw").value.trim(),
      brief = $("brief").value,
      ai = $("engine").selectedIndex === 1;
    if (!r) return $("raw").focus();
    let s = fresh
      ? create($("kind").value, r, $("brand").value.trim())
      : clone(current());
    let a = fresh
      ? s.home[0]
      : /header|brand/i.test(r)
        ? s.header
        : /hero/i.test(r)
          ? s[pg].find((x) => x.id === "hero")
          : chosen(s);
    let progress = $("guidedProgress"),
      go = $("go"),
      ctl = new AbortController();
    job = ctl;
    try {
      if (!a || a.locked || (!fresh && /hero/i.test(r) && /header/i.test(r)))
        throw Error("Choose one unlocked section. Use Design to check locks.");
      let patch = {},
        usage = "";
      if (ai) {
        go.disabled = true;
        progress.innerHTML =
          "Waiting for Workers AI… <button id=stop>Cancel</button>";
        $("stop").onclick = cancel;
        let { title, body, button } = a;
        let res = await fetch("/api/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.any([ctl.signal, AbortSignal.timeout(45000)]),
          body: JSON.stringify({
            brief,
            title,
            body,
            button,
            kind: s.kind,
            page: fresh ? "home" : pg,
            task: fresh ? "website" : "patch",
            brand: fresh ? s.header.title : undefined,
            destination: fresh ? s.page : undefined,
          }),
        });
        if (res.status === 401) throw Error("Sign in to use hosted AI.");
        if (res.status === 429)
          throw Error(
            "Daily AI limit reached. Local templates remain available.",
          );
        if (!res.ok)
          throw Error(
            "Workers AI unavailable (" +
              res.status +
              "). Check configuration or quota. Select Local templates to continue.",
          );
        let result = await res.json();
        if (fresh) {
          let x = result.site;
          patch = { title: x.title, body: x.body, button: x.button };
          s.home[1].title = x.intro;
          s.more[0].body = x.lead;
          s.more.at(-1).title = x.contact;
          if (s.kind !== "Grocery")
            x.items.forEach((item, i) => {
              Object.assign(s.home[i + 2], {
                title: item.name,
                body: item.summary,
              });
              Object.assign(s.more[i + 1], {
                title: item.name,
                body: item.detail,
              });
            });
          s.style = x.style;
        } else patch = result.patch;
        usage = " · Workers AI · " + (result.tokens ?? "unknown") + " tokens";
      } else {
        let t = brief.split("\nEdit ")[0];
        if (/darker|darken/i.test(t)) patch.dark = true;
        if (/lighter/i.test(t)) patch.dark = false;
        if (/center/i.test(t)) patch.align = "center";
        let color = t.match(/#[0-9a-f]{6}/i);
        if (color) patch.color = color[0];
        for (let [key, pattern] of [
          ["button", /(?:button|cta)(?: text)? to (.+)/i],
          ["title", /(?:title|heading|brand|header) to (.+)/i],
        ]) {
          let m = t.match(pattern);
          if (m) patch[key] = m[1].replace(/^["“]|[”".]+$/g, "");
        }
        if (!fresh && !Object.keys(patch).length) {
          tab(true);
          throw Error(
            "Local templates support title, button, alignment, hex colors and darkness. Close this panel to edit manually.",
          );
        }
      }
      if (fresh) {
        let style = $("look").value;
        s.style =
          style === "Auto"
            ? s.style ||
              (/technical|developer|coding/i.test(brief)
                ? "Technical"
                : /modern|minimal|clean/i.test(brief) || s.kind === "Business"
                  ? "Modern"
                  : "Editorial")
            : style;
        s.motion = $("motion").value === "Subtle";
        const [font, color, pad] = {
          Modern: ["Arial", "#19375a", 40],
          Editorial: ["Georgia", s.header.color, 56],
          Technical: ["monospace", "#1b4240", 32],
        }[s.style];
        for (let b of [s.header, ...s.home, ...s.more])
          Object.assign(b, { font, color: s.mono ? "#000000" : color, pad });
      }
      if (fresh) {
        let hue =
          brief.match(/#[0-9a-f]{6}\b/i)?.[0] ||
          Object.entries({
            red: "#932625",
            green: "#135d37",
            blue: "#153f91",
            purple: "#57298b",
            pink: "#922f5a",
            orange: "#9b4614",
            black: "#111111",
          }).find(([k]) => new RegExp("\\b" + k + "\\b", "i").test(r))?.[1];
        if (hue && !s.mono)
          for (let b of [s.header, ...s.home, ...s.more]) b.color = hue;
        if (/dark (mode|theme|background)/i.test(r))
          for (let b of [...s.home, ...s.more]) b.dark = true;
      }
      if (fresh && !ai) {
        let line = brief.match(
          /(?:headline|title|heading)[: ]+["“]?([^"”\n]+)/i,
        );
        if (line) patch.title = line[1];
      }
      if ($("goal")?.value) patch.button = $("goal").value;
      for (let [k, v] of Object.entries(patch)) {
        if (
          !(
            a === s.header
              ? ["title", "color"]
              : ["title", "body", "button", "dark", "align", "color"]
          ).includes(k)
        )
          throw Error("Unsupported field for this section");
        a[k] = v;
      }
      validate(s);
      if (!D.open || ctl.signal.aborted || base !== p.stamp) return;
      if (fresh) {
        let name = s.header.title + (s.kind === "Travel" ? " Travel" : "");
        dialog(
          "Review website",
          "<b>" +
            esc(name) +
            "</b><p>Home · " +
            s.page +
            "</p><h3>" +
            esc(a.title) +
            "</h3><p>" +
            esc(a.body) +
            "</p>" +
            esc(a.button + usage) +
            "<p>" +
            esc(s.style) +
            " · " +
            (s.motion ? "Subtle motion" : "Motion off") +
            "</p><details><summary>Review both pages</summary>" +
            [...s.home.slice(1), ...s.more]
              .map(
                (b) =>
                  "<p><b>" + esc(b.title) + "</b><br>" + esc(b.body) + "</p>",
              )
              .join("") +
            "</details>" +
            "<hr><button class=prime id=build>Create project</button>",
        );
        $("build").onclick = async () => {
          await start(s, name, usage);
          mobile(false);
        };
      } else review(s, r + usage, base);
    } catch (e) {
      progress.textContent = ctl.signal.aborted
        ? "Cancelled. Draft preserved."
        : e.message;
      if (ai && !ctl.signal.aborted) {
        let retry = document.createElement("button");
        retry.textContent = "Use local draft";
        retry.onclick = () => {
          $("engine").selectedIndex = 0;
          go.click();
        };
        progress.append(retry);
      }
    } finally {
      go.disabled = false;
    }
  };
}
D.addEventListener("close", () => job?.abort());
$("q").onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    sendChat();
  }
};
function download(name, data) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
async function bytes(src) {
  let r = await fetch(src);
  if (!r.ok) throw Error("Missing asset");
  return new Uint8Array(await r.arrayBuffer());
}
async function pack() {
  let v = p.at + 1,
    f = files(current()),
    out = {};
  auditSite(current(), f);
  for (let [name, data] of Object.entries(f))
    out[name] = /\.(webp|jpg)$/.test(name)
      ? await bytes(data)
      : fflate.strToU8(data);
  download("Website-v" + v + ".zip", fflate.zipSync(out, { level: 0 }));
}
function source() {
  let f = files(current());
  $("code").innerHTML =
    "<div class=row><select id=file>" +
    Object.keys(f)
      .map((k) => "<option>" + k + "</option>")
      .join("") +
    '</select><button id=copy>Copy</button><button id=fork>Edit copy</button><button id=single>Download</button><button id=find>Find</button></div><textarea id=src readonly aria-label="Generated source"></textarea><img id=asset hidden style="max-width:100%">';
  let field = $("src"),
    file = $("file");
  file.value = pg === "home" ? "index.html" : "more.html";
  $("fork").onclick = () => editCopy(f, file.value);
  (file.onchange = () => {
    let img = /\.(webp|jpg)$/.test(file.value);
    field.hidden = img;
    $("asset").hidden = !img;
    if (img) $("asset").src = f[file.value];
    else field.value = f[file.value];
    $("fork").disabled = $("copy").disabled = $("find").disabled = img;
  })();
  $("copy").onclick = () => navigator.clipboard.writeText(field.value);
  $("find").onclick = async () => {
    let t = await question("Find text", "", "Find");
    if (t) {
      let n = field.value.indexOf(t, field.selectionEnd);
      if (n < 0) n = field.value.indexOf(t);
      if (n >= 0) {
        field.focus();
        field.setSelectionRange(n, n + t.length);
      }
    }
  };
  $("single").onclick = async () =>
    download(
      file.value,
      field.hidden ? await bytes(f[file.value]) : field.value,
    );
}
init();
function openStorage(scope) {
  let req = indexedDB.open("saqven-" + scope, 1);
  req.onupgradeneeded = () =>
    req.result.createObjectStore("projects", { keyPath: "id" });
  req.onerror = () => fail("Allow local storage and reload.");
  req.onsuccess = async () => {
    db = req.result;
    let all = await store((t) => t.getAll());
    if (all.length)
      openProject(all.find((x) => x.id === localStorage.last) || all[0]);
    else
      start(
        create(
          "Travel",
          "Make a stylish travel website for Altura with mountain trips.",
        ),
        "Altura Travel · Starter",
      );
  };
}
function editCopy(f, key) {
  const storage = "copy:" + p.id + ":" + p.at;
  let history = JSON.parse(localStorage.getItem(storage) || "[]");
  let base = Object.fromEntries(
    Object.entries(f).filter(([k]) => !/\.(webp|jpg)$/.test(k)),
  );
  let working = clone(history.at(-1) || base);
  dialog(
    "Source copy · v" + (p.at + 1),
    '<p>Separate from Design, preview, backup and Publish. Saved copies stay in this browser. Changes cannot be imported into Design.</p><select id=manualFile></select><select id=snapshot></select><textarea spellcheck=false id=manual style="height:40vh;font:13px monospace"></textarea><button id=saveCopy>Save copy</button><button id=resetCopy>Reset file</button><button id=zipCopy>Download copy</button><p id=notice></p>',
  );
  let input = $("manual"),
    menu = $("manualFile"),
    versions = $("snapshot");
  Object.keys(base).forEach((n) => menu.add(new Option(n, n)));
  menu.value = key;
  function refresh() {
    versions.replaceChildren(new Option("Generated", "-1"));
    history.forEach((x, i) => versions.add(new Option("Copy " + (i + 1), i)));
    versions.value = history.length - 1;
    menu.onchange();
  }
  menu.onchange = () => {
    input.readOnly = menu.value.endsWith(".js");
    input.value = working[menu.value];
  };
  input.oninput = () => {
    working[menu.value] = input.value;
    $("notice").textContent = "Unsaved copy";
  };
  versions.onchange = () => {
    working = clone(history[+versions.value] || base);
    menu.onchange();
  };
  $("resetCopy").onclick = () => {
    input.value = base[menu.value];
    input.oninput();
  };
  function check() {
    for (let [n, v] of Object.entries(working)) {
      if (Object.hasOwn(base, n) && v === base[n]) continue;
      if (n.endsWith(".js"))
        throw Error("Generated scripts are read-only in source copies.");
      if (
        n.endsWith(".html") &&
        typeof v === "string" &&
        Object.hasOwn(base, n)
      ) {
        for (const tag of base[n].match(
          /<script src="(?:cart|interactions)\.js"><\/script>|<form class="sq-tools" id="sq-mail"[^>]*>/g,
        ) || []) {
          if (!v.includes(tag))
            throw Error("Keep generated behavior tags intact.");
          v = v.replace(tag, "");
        }
      }
      if (
        !Object.hasOwn(base, n) ||
        typeof v !== "string" ||
        v.length > 180000 ||
        !v.trim() ||
        /<\s*(script|iframe|object|embed|base|form|meta\s+http-equiv)|\son\w+\s*=|javascript:|@import|url\s*\(/i.test(
          v,
        ) ||
        (n.endsWith(".html") && !/<title>/i.test(v)) ||
        (n.endsWith(".css") && v.split("{").length !== v.split("}").length)
      )
        throw Error(
          "Check " +
            n +
            ". Only static HTML and CSS with a title and balanced CSS braces are supported.",
        );
    }
  }
  $("saveCopy").onclick = () => {
    try {
      check();
      let next = [...history, clone(working)];
      localStorage.setItem(storage, JSON.stringify(next));
      history = next;
      refresh();
      $("notice").textContent = "Saved locally";
    } catch (e) {
      $("notice").textContent = e.message;
    }
  };
  $("zipCopy").onclick = async () => {
    try {
      check();
      let zip = {};
      for (let [n, v] of Object.entries(f))
        zip[n] = /\.(webp|jpg)$/.test(n)
          ? await bytes(v)
          : fflate.strToU8(working[n]);
      download("Manual-site.zip", fflate.zipSync(zip, { level: 0 }));
    } catch (e) {
      $("notice").textContent = e.message;
    }
  };
  refresh();
}
