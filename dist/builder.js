import {
  normalize,
  localPlan,
  html,
  files,
  audit,
  MAX_PAGES,
} from "./engine.js";
const $ = (id) => document.getElementById(id),
  text = (tag, value) =>
    Object.assign(document.createElement(tag), { textContent: value });
let account = {},
  site = localPlan("Your website", 3),
  page = 0,
  selected = 0,
  history = [],
  cursor = -1,
  id = crypto.randomUUID(),
  revision = 0,
  busy = false,
  stop = false,
  storageKey = "sq18:guest",
  pendingImage = null,
  dirty = false;
const copy = (v) => structuredClone(v);
function message(value) {
  const el = text("p", value);
  $("feed").append(el);
  while ($("feed").children.length > 12) $("feed").firstChild.remove();
  el.scrollIntoView({ block: "nearest" });
}
function option(select, value, label) {
  select.add(new Option(label, value));
}
function choices(select, values, current) {
  select.replaceChildren();
  for (const [v, l] of values) option(select, v, l);
  select.value = current;
}
function persist() {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ id, revision, site, dirty }),
    );
    $("saveflag").textContent = dirty
      ? "Saved on device · cloud unsynced"
      : "Saved on device";
  } catch {
    $("saveflag").textContent = "Local storage full — export a backup";
  }
}
function commit(next) {
  site = normalize(next);
  history = history.slice(0, cursor + 1);
  history.push(copy(site));
  if (history.length > 12) history.shift();
  cursor = history.length - 1;
  dirty = true;
  persist();
  render();
}
function render() {
  page = Math.min(page, site.pages.length - 1);
  const p = site.pages[page];
  selected = Math.min(selected, p.sections.length - 1);
  const s = p.sections[selected];
  $("motion").value = site.theme.motion ? "yes" : "no";
  $("versions").disabled = busy || !revision;
  $("projectname").textContent = site.name;
  $("name").value = site.name;
  for (const k of ["bg", "fg", "accent", "font"]) $(k).value = site.theme[k];
  choices(
    $("page"),
    site.pages.map((p, i) => [String(i), p.title]),
    String(page),
  );
  choices(
    $("section"),
    p.sections.map((s, i) => [String(i), s.title || s.type]),
    String(selected),
  );
  for (const k of [
    "title",
    "body",
    "type",
    "layout",
    "align",
    "button",
    "email",
    "credit",
  ])
    $(k).value = s[k] || "";
  choices(
    $("target"),
    [["", "No destination"], ...site.pages.map((p) => [p.id, p.title])],
    s.target,
  );
  $("items").value = s.items.map((x) => x.title + " | " + x.body).join("\n");
  $("image").value = "";
  pendingImage = null;
  $("frame").srcdoc = html(site, p, true);
  $("checkcount").textContent = audit(site).length + " checks to review";
  const source = files(site);
  choices(
    $("file"),
    Object.keys(source).map((k) => [k, k]),
    p.id + ".html",
  );
  $("code").textContent = source[$("file").value];
  $("undo").disabled = cursor <= 0 || busy;
  $("redo").disabled = cursor >= history.length - 1 || busy;
}
function reset(
  next,
  newId = crypto.randomUUID(),
  rev = 0,
  unsaved = rev === 0,
) {
  site = normalize(next);
  page = selected = 0;
  id = newId;
  revision = rev;
  history = [copy(site)];
  cursor = 0;
  dirty = unsaved;
  render();
  persist();
}
async function api(path, data) {
  const headers = account.user ? { "X-Saqven-Account": account.user.id } : {};
  const r = await fetch(
    path,
    data === undefined
      ? { cache: "no-store", headers }
      : {
          method: "POST",
          headers: { ...headers, "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
  );
  let j;
  try {
    j = await r.json();
  } catch {
    throw Error("Server unavailable. Check configuration.");
  }
  if (!r.ok || j.error) throw Error(j.error || "Request failed");
  return j;
}
function setBusy(value) {
  busy = value;
  for (const k of ["compose", "edit"]) $(k).inert = value;
  for (const k of [
    "managepage",
    "versions",
    "motion",
    "generate",
    "expand",
    "batch",
    "new",
    "save",
    "projects",
    "publish",
    "addpage",
    "addsection",
    "name",
    "bg",
    "fg",
    "accent",
    "font",
    "up",
    "down",
    "remove",
    "searchimage",
    "removeimage",
    "undo",
    "redo",
  ])
    $(k).disabled = value;
  $("stop").hidden = !value;
  if (value) $("compose").inert = false;
  else render();
}
async function generate(kind) {
  if (busy) return;
  const prompt = $("prompt").value.trim();
  if (!prompt) {
    message("Enter a website description or edit instruction.");
    return;
  }
  const count = Number($("count").value);
  if (
    kind === "plan" &&
    (!Number.isInteger(count) || count < 1 || count > MAX_PAGES)
  ) {
    message("Choose 1–24 pages.");
    return;
  }
  if (
    kind === "plan" &&
    dirty &&
    !confirm(
      "Replace the current local draft? Save it first to keep a cloud copy.",
    )
  )
    return;
  if (kind === "plan" && $("mode").value === "local") {
    reset(localPlan(prompt, count));
    message("Created a local outline. Add your own content or refine with AI.");
    return;
  }
  if (!account.ai) {
    message("AI is not configured. You can choose Local outline instead.");
    return;
  }
  if (!account.user && !account.local) {
    message("Sign in through Classic Studio to use server AI.");
    return;
  }
  stop = false;
  setBusy(true);
  try {
    if (kind === "plan") {
      message("Planning pages and visual direction…");
      const r = await api("/api/builder", { task: "plan", prompt, count });
      reset(r.site);
      message(
        "AI plan ready: " +
          site.pages.length +
          " pages. Refine pages individually or in sequence.",
      );
    } else {
      const pages =
        kind === "batch" ? site.pages.map((p) => p.id) : [site.pages[page].id];
      const jobKey = storageKey + ":batch:" + id;
      if (kind === "batch") {
        const prior = JSON.parse(sessionStorage.getItem(jobKey) || "null");
        if (
          prior?.prompt === prompt &&
          prior.pages?.join() === pages.join() &&
          prior.done > 0 &&
          confirm("Continue with the next unfinished page?")
        )
          pages.splice(0, prior.done);
      }
      for (let i = 0; i < pages.length && !stop; i++) {
        message("Refining page " + (i + 1) + " of " + pages.length + "…");
        const r = await api("/api/builder", {
          task: "page",
          prompt,
          count: site.pages.length,
          page: pages[i],
          site,
        });
        commit(r.site);
        if (kind === "batch") {
          sessionStorage.setItem(
            jobKey,
            JSON.stringify({
              prompt,
              pages: site.pages.map((p) => p.id),
              done: site.pages.length - pages.length + i + 1,
            }),
          );
          if (i === pages.length - 1) sessionStorage.removeItem(jobKey);
        }
        message(
          "Saved " +
            site.pages.find((p) => p.id === pages[i]).title +
            (r.retried ? " after retry." : "."),
        );
      }
      if (stop) message("Stopped. Completed pages are preserved.");
    }
  } catch (e) {
    message(e.message + " Your last successful draft is preserved.");
  } finally {
    setBusy(false);
  }
}
$("compose").onsubmit = (e) => {
  e.preventDefault();
  generate("plan");
};
$("expand").onclick = () => generate("page");
$("batch").onclick = () => generate("batch");
$("stop").onclick = () => {
  stop = true;
  message("Stopping after the current request.");
};
$("new").onclick = () => {
  if (busy) return;
  modal("New project", (box) => {
    box.append(
      text("p", "Export or cloud-save this project before starting another."),
    );
    action(box, "Create new outline", () => {
      reset(localPlan("New website", 3));
      $("dialog").close();
    });
  });
};
$("page").onchange = () => {
  page = Number($("page").value);
  selected = 0;
  render();
};
$("section").onchange = () => {
  selected = Number($("section").value);
  render();
};
window.addEventListener("message", (e) => {
  if (
    e.source !== $("frame").contentWindow ||
    e.origin !== "null" ||
    !e.data?.sq
  )
    return;
  if (typeof e.data.page === "string") {
    const n = site.pages.findIndex((p) => p.id + ".html" === e.data.page);
    if (n >= 0) {
      page = n;
      selected = 0;
      render();
      return;
    }
  }
  if (!busy && /^s\d+$/.test(e.data.section || "")) {
    const n = site.pages[page].sections.findIndex(
      (s) => s.id === e.data.section,
    );
    if (n >= 0) {
      selected = n;
      choices(
        $("section"),
        site.pages[page].sections.map((s, i) => [String(i), s.title || s.type]),
        String(n),
      );
      render();
    }
  }
});
$("device").onchange = () => {
  $("frame").style.width = $("device").value;
};
$("codemode").onclick = () => {
  $("frame").hidden = true;
  $("codeview").hidden = false;
};
$("previewmode").onclick = () => {
  $("frame").hidden = false;
  $("codeview").hidden = true;
};
$("file").onchange = () => {
  $("code").textContent = files(site)[$("file").value];
};
$("name").onchange = () => {
  const next = copy(site);
  next.name = $("name").value;
  commit(next);
};
for (const k of ["bg", "fg", "accent", "font"])
  $(k).onchange = () => {
    const next = copy(site);
    next.theme[k] = $(k).value;
    commit(next);
  };
$("undo").onclick = () => {
  if (cursor > 0) {
    site = copy(history[--cursor]);
    dirty = true;
    persist();
    render();
  }
};
$("redo").onclick = () => {
  if (cursor < history.length - 1) {
    site = copy(history[++cursor]);
    dirty = true;
    persist();
    render();
  }
};
$("addpage").onclick = () => {
  if (site.pages.length >= MAX_PAGES) return message("Page limit reached.");
  modal("Add page", (box) => {
    const input = text("input", "");
    input.placeholder = "Page name";
    box.append(input);
    action(box, "Add", () => {
      const title = input.value.trim();
      const key = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 60);
      if (
        !key ||
        /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/.test(key) ||
        site.pages.some((p) => p.id === key)
      )
        return message("Choose a unique page name.");
      const next = copy(site);
      next.pages.push({
        id: key,
        title,
        sections: [{ type: "hero", title, body: "Add content here." }],
      });
      page = next.pages.length - 1;
      selected = 0;
      commit(next);
      $("dialog").close();
    });
  });
};
$("addsection").onclick = () => {
  const next = copy(site),
    rows = next.pages[page].sections;
  if (rows.length >= 14) return message("Section limit reached.");
  rows.push({ type: "text", title: "New section", body: "Add content here." });
  selected = rows.length - 1;
  commit(next);
};
function move(d) {
  const next = copy(site),
    rows = next.pages[page].sections,
    n = selected + d;
  if (n < 0 || n >= rows.length) return;
  [rows[n], rows[selected]] = [rows[selected], rows[n]];
  selected = n;
  commit(next);
}
$("up").onclick = () => move(-1);
$("down").onclick = () => move(1);
$("remove").onclick = () => {
  const next = copy(site);
  if (next.pages[page].sections.length === 1)
    return message("Keep at least one section.");
  next.pages[page].sections.splice(selected, 1);
  commit(next);
};
async function imageData(blob) {
  if (blob.size > 5000000 || !/^image\/(jpeg|png|webp)$/.test(blob.type))
    throw Error("Choose a JPEG, PNG or WebP under 5 MB.");
  const bitmap = await createImageBitmap(blob),
    c = document.createElement("canvas"),
    scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  c.width = Math.max(1, Math.round(bitmap.width * scale));
  c.height = Math.max(1, Math.round(bitmap.height * scale));
  c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  const data = c.toDataURL("image/webp", 0.72);
  if (data.length > 350000)
    throw Error("Image is too detailed. Resize it first.");
  return data;
}
$("image").onchange = async () => {
  try {
    if ($("image").files[0])
      pendingImage = await imageData($("image").files[0]);
    message("Image ready. Add attribution and apply changes.");
  } catch (e) {
    message(e.message);
  }
};
$("removeimage").onclick = () => {
  const next = copy(site);
  next.pages[page].sections[selected].image = "";
  next.pages[page].sections[selected].credit = "";
  commit(next);
};
$("edit").onsubmit = (e) => {
  e.preventDefault();
  const next = copy(site),
    s = next.pages[page].sections[selected];
  for (const k of [
    "title",
    "body",
    "type",
    "layout",
    "align",
    "button",
    "email",
    "credit",
    "target",
  ])
    s[k] = $(k).value;
  s.items = $("items")
    .value.split("\n")
    .filter((x) => x.trim())
    .map((x) => {
      const [title, ...body] = x.split("|");
      return { title, body: body.join("|") };
    });
  if (pendingImage) s.image = pendingImage;
  commit(next);
  message("Section updated.");
};
function modal(title, fn) {
  if ($("dialog").open) $("dialog").close();
  $("dialogtitle").textContent = title;
  const old = $("dialogbody"),
    box = old.cloneNode(false);
  old.replaceWith(box);
  fn(box);
  $("dialog").showModal();
}
function action(box, label, fn) {
  const b = text("button", label);
  b.type = "button";
  b.onclick = fn;
  box.append(b);
  return b;
}
$("close").onclick = () => $("dialog").close();
$("usage").onclick = () =>
  modal("Daily AI allowance", async (box) => {
    try {
      const data = await api("/api/builderusage");
      box.append(
        text(
          "p",
          "Your attempts: " + data.personal + " / " + data.personalLimit,
        ),
        text("p", "Studio attempts: " + data.shared + " / " + data.sharedLimit),
        text(
          "p",
          "Resets at " +
            data.reset +
            ". Failed requests and retries may consume attempts. Cloudflare has separate model and neuron limits.",
        ),
      );
    } catch (e) {
      box.append(text("p", e.message));
    }
  });
$("checks").onclick = () =>
  modal("Site checks", (box) => {
    const issues = audit(site);
    box.append(
      text(
        "p",
        issues.length
          ? "Review the following before publishing."
          : "No missing headings or internal link targets detected.",
      ),
    );
    for (const issue of issues) box.append(text("p", issue));
    box.append(
      text(
        "p",
        "Check appearance, accessibility and external services manually. This is a structural check, not a full browser or security audit.",
      ),
    );
  });
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$("export").onclick = () => {
  const entries = Object.fromEntries(
    Object.entries(files(site)).map(([k, v]) => [k, fflate.strToU8(v)]),
  );
  download(
    "saqven-site.zip",
    new Blob([fflate.zipSync(entries)], { type: "application/zip" }),
  );
};
async function save() {
  if (busy) return;
  const old = revision;
  const snapshot = copy(site),
    project = id;
  setBusy(true);
  try {
    const r = await api("/api/projects", {
      id: project,
      revision: old,
      site: snapshot,
    });
    revision = r.revision;
    dirty = false;
    persist();
    message("Project saved (revision " + revision + ").");
  } catch (e) {
    message(e.message);
  } finally {
    setBusy(false);
  }
}
$("save").onclick = save;
$("motion").onchange = () => {
  const next = copy(site);
  next.theme.motion = $("motion").value === "yes";
  commit(next);
};
$("managepage").onclick = () =>
  modal("Page settings", (box) => {
    const field = text("input", "");
    field.value = site.pages[page].title;
    field.maxLength = 70;
    box.append(field);
    action(box, "Rename page", () => {
      if (!field.value.trim()) return;
      const next = copy(site);
      next.pages[page].title = field.value.trim();
      commit(next);
      $("dialog").close();
    });
    if (page > 0)
      action(box, "Remove page", () => {
        if (!confirm("Remove this page and clear buttons that link to it?"))
          return;
        const next = copy(site),
          [gone] = next.pages.splice(page, 1);
        for (const p of next.pages)
          for (const s of p.sections)
            if (s.target === gone.id) {
              s.target = "";
              s.button = "";
            }
        page = selected = 0;
        commit(next);
        $("dialog").close();
      });
  });
$("versions").onclick = () =>
  modal("Saved project history", async (box) => {
    try {
      const result = await api("/api/projects?id=" + id + "&history=1");
      if (!result.history.length)
        box.append(text("p", "Save another revision to build a history."));
      for (const row of result.history)
        action(
          box,
          "Load revision " +
            row.revision +
            " · " +
            new Date(row.updated).toLocaleString(),
          async () => {
            try {
              const previous = await api(
                "/api/projects?id=" + id + "&version=" + row.revision,
              );
              commit(previous.site);
              $("dialog").close();
              message(
                "Loaded as a draft. Use Save project to create a new revision.",
              );
            } catch (e) {
              box.append(text("p", e.message));
            }
          },
        );
    } catch (e) {
      box.append(text("p", e.message));
    }
  });
$("projects").onclick = () =>
  modal(
    account.local ? "Local SQLite projects" : "Cloud projects",
    async (box) => {
      const info = text(
        "p",
        "Trash is recoverable for 30 days. Up to five previous saves are kept per project.",
      );
      box.append(info);
      try {
        const r = await api("/api/projects");
        if (!r.projects.length) box.append(text("p", "No saved projects yet."));
        for (const p of [...r.projects, ...r.trash]) {
          const row = text("div", "");
          row.className = "choice";
          row.append(text("span", p.name + " · v" + p.revision));
          if (!p.deleted)
            action(row, "Open", async () => {
              if (
                dirty &&
                !confirm(
                  "Replace your unsynced local draft with this saved copy?",
                )
              )
                return;
              try {
                const data = await api("/api/projects?id=" + p.id);
                reset(data.site, data.id, data.revision);
                $("dialog").close();
              } catch (e) {
                info.textContent = e.message;
              }
            });
          action(row, p.deleted ? "Restore" : "Trash", async () => {
            if (!p.deleted && !confirm("Move " + p.name + " to trash?")) return;
            try {
              const r = await api("/api/projects", {
                action: p.deleted ? "restore" : "delete",
                id: p.id,
                revision: p.revision,
              });
              if (id === p.id) {
                if (p.deleted) revision = r.revision;
                else {
                  id = crypto.randomUUID();
                  revision = 0;
                  dirty = true;
                }
                persist();
                render();
              }
              $("dialog").close();
              message(
                p.deleted
                  ? "Project restored."
                  : "Saved project moved to trash.",
              );
            } catch (e) {
              info.textContent = e.message;
            }
          });
          box.append(row);
        }
      } catch (e) {
        info.textContent = e.message;
      }
    },
  );
$("searchimage").onclick = () =>
  modal("Search Wikimedia Commons", (box) => {
    const query = text("input", "");
    query.placeholder = "Image subject";
    query.value = site.pages[page].sections[selected].title;
    box.append(
      text(
        "p",
        "Search uses Wikimedia Commons. Review the source, license and depicted subject rights before use.",
      ),
      query,
    );
    const results = text("div", "");
    action(box, "Search", async () => {
      results.textContent = "Searching…";
      try {
        const q = new URLSearchParams({
          origin: "*",
          action: "query",
          format: "json",
          generator: "search",
          gsrsearch: query.value + " filetype:bitmap",
          gsrnamespace: 6,
          gsrlimit: 12,
          prop: "imageinfo",
          iiprop: "url|mime|extmetadata",
          iiurlwidth: 600,
        });
        const r = await fetch("https://commons.wikimedia.org/w/api.php?" + q, {
          credentials: "omit",
          signal: AbortSignal.timeout(12000),
        });
        const data = await r.json();
        results.replaceChildren();
        for (const p of Object.values(data.query?.pages || {})) {
          const info = p.imageinfo?.[0],
            meta = info?.extmetadata,
            license = meta?.LicenseShortName?.value,
            url = info?.thumburl;
          if (
            !["CC0", "CC BY 4.0", "CC BY 3.0"].includes(license) ||
            !url?.startsWith("https://upload.wikimedia.org/") ||
            !meta?.Artist?.value
          )
            continue;
          const row = text("div", "");
          row.className = "choice";
          const img = new Image();
          img.src = url;
          img.alt = p.title;
          img.referrerPolicy = "no-referrer";
          const link = text("a", license + " · " + p.title);
          link.href =
            "https://commons.wikimedia.org/wiki/" + encodeURIComponent(p.title);
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          row.append(img, link);
          action(row, "Use", async () => {
            try {
              const result = await fetch(url, {
                credentials: "omit",
                redirect: "error",
                signal: AbortSignal.timeout(12000),
              });
              const asset = await imageData(await result.blob());
              const next = copy(site),
                s = next.pages[page].sections[selected];
              s.image = asset;
              s.credit =
                meta.Artist.value.replace(/<[^>]*>/g, "") +
                " · " +
                license +
                " · " +
                link.href +
                " · resized";
              commit(next);
              $("dialog").close();
            } catch (e) {
              results.append(text("p", e.message));
            }
          });
          results.append(row);
        }
        if (!results.children.length)
          results.textContent = "No eligible image found.";
      } catch {
        results.textContent =
          "Search unavailable. Upload an image you have permission to use.";
      }
    });
    box.append(results);
  });
function encoded(v) {
  const bytes = new TextEncoder().encode(v);
  let str = "";
  for (let i = 0; i < bytes.length; i += 8192)
    str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(str);
}
$("publish").onclick = () =>
  modal("Publish website", (box) => {
    box.append(
      text(
        "p",
        "Publish a reviewed static snapshot. GitHub creates a separate branch. Other providers create a new site or project that may be public. Provider usage charges may apply. Review site checks before publishing.",
      ),
    );
    const provider = text("select", "");
    option(provider, "cloud", "Cloudflare Workers");
    option(provider, "github", "GitHub branch");
    option(provider, "netlify", "Netlify new site");
    option(provider, "vercel", "Vercel new project");
    box.append(provider);
    const destination = text("input", "");
    destination.placeholder = "Cloudflare account ID";
    const token = text("input", "");
    token.placeholder = "Scoped token";
    token.type = "password";
    token.autocomplete = "off";
    const zone = text("input", "");
    zone.placeholder = "Optional zone ID";
    const domain = text("input", "");
    domain.placeholder = "Optional unused hostname";
    box.append(destination, token, zone, domain);
    provider.onchange = () => {
      destination.value = "";
      token.value = "";
      destination.placeholder =
        provider.value === "cloud"
          ? "Cloudflare account ID"
          : provider.value === "github"
            ? "owner/repository"
            : "Optional Vercel team ID";
      destination.hidden = provider.value === "netlify";
      zone.hidden = domain.hidden = provider.value !== "cloud";
    };
    const out = text("p", "");
    let request = null;
    const review = action(box, "Review connection", async () => {
      review.disabled = true;
      try {
        request = {
          revision: Math.max(1, cursor + 1),
          assets: Object.fromEntries(
            Object.entries(files(site)).map(([k, v]) => [k, encoded(v)]),
          ),
        };
        const key = token.value.trim();
        request[provider.value] =
          provider.value === "cloud"
            ? {
                account: destination.value.trim(),
                token: key,
                zone: zone.value.trim(),
                domain: domain.value.trim(),
              }
            : provider.value === "github"
              ? { repo: destination.value.trim(), token: key }
              : provider.value === "vercel"
                ? { team: destination.value.trim(), token: key }
                : { token: key };
        const r = await api("/api/release", { action: "review", request });
        out.textContent =
          r.files +
          " files · " +
          r.branch +
          (r.sub ? "." + r.sub + ".workers.dev" : "") +
          (r.domain ? " · attach " + r.domain : "") +
          (r.extra ? " · " + r.extra : "");
        if (!$("dialog").open || !box.isConnected) {
          request = null;
          return;
        }
        const approve = action(box, "Approve and publish", async () => {
          approve.disabled = true;
          try {
            const data = await api("/api/release", {
              action: "publish",
              request,
              approval: r.approval,
            });
            out.textContent =
              "Provider accepted the release. " +
              (data.receipt.verified
                ? "Homepage verified."
                : "Verify the destination in the provider dashboard.");
            for (const v of [data.receipt.url, data.receipt.git])
              if (v && /^https:\/\//i.test(v)) {
                const a = text("a", v);
                a.href = v;
                a.target = "_blank";
                a.rel = "noopener noreferrer";
                box.append(a);
              }
          } catch (e) {
            out.textContent = e.message + " Check provider before retrying.";
          } finally {
            request = null;
            token.value = "";
          }
        });
        token.value = "";
        for (const el of [provider, destination, token, zone, domain])
          el.disabled = true;
      } catch (e) {
        out.textContent = e.message;
        review.disabled = false;
        request = null;
      }
    });
    box.append(out);
    $("dialog").addEventListener(
      "close",
      () => {
        token.value = "";
        request = null;
      },
      { once: true },
    );
  });
async function init() {
  try {
    account = await api("/api/account");
  } catch {}
  storageKey = "sq18:" + (account.user?.id || "guest");
  $("account").textContent = account.user?.name || "Sign in";
  if (!account.ai || (!account.user && !account.local))
    $("mode").value = "local";
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved) reset(saved.site, saved.id, saved.revision, saved.dirty ?? true);
    else reset(site, undefined, 0, false);
  } catch {
    reset(site, undefined, 0, false);
  }
  const brief = sessionStorage.getItem("sq18-brief");
  if (account.local) $("save").textContent = "Save to SQLite";
  if (!brief) {
    try {
      const prior = JSON.parse(
        sessionStorage.getItem(storageKey + ":batch:" + id),
      );
      if (prior) {
        $("prompt").value = prior.prompt;
        message(
          "A refinement was interrupted. Choose Refine all pages to resume.",
        );
        return;
      }
    } catch {}
  }
  if (brief) {
    $("prompt").value = brief;
    sessionStorage.removeItem("sq18-brief");
    $("prompt").focus();
  }
  message(
    account.ai
      ? "AI connection configured. Generation uses your shared daily allowance."
      : "AI unavailable. Local outlines and editing still work.",
  );
}
async function checkIdentity() {
  if (document.visibilityState !== "visible" || !account.user || account.local)
    return;
  try {
    const latest = await api("/api/account");
    if (latest.user?.id !== account.user.id) location.reload();
  } catch {}
}
document.addEventListener("visibilitychange", checkIdentity);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) checkIdentity();
});
init();
