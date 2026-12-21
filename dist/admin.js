const $ = (id) => document.getElementById(id);
const labels = {
  today: "Visitor browsers today",
  accounts: "Accounts",
  creators: "AI users today",
  used: "Attempts today",
  cap: "Daily attempt cap",
  completed: "Builder successes today",
  failed: "Builder errors today",
  tokens: "Reported AI tokens today",
  projects: "Cloud projects",
  bytes: "Project bytes including trash",
  releases: "Submitted releases retained",
  views: "Tracked views",
  browsers: "Tracked browsers",
};
function button(label, fn) {
  const el = document.createElement("button");
  el.textContent = label;
  el.onclick = fn;
  $("tools").append(el);
}

let expiry,
  revision = 0;
function clear() {
  clearTimeout(expiry);
  $("dashboard").hidden = true;
  $("login").hidden = true;
  $("notice").textContent = "";
  $("password").value = "";
  for (const id of ["numbers", "tools", "log"]) $(id).replaceChildren();
}
function signIn(message = "") {
  revision++;
  clear();
  $("login").hidden = false;
  $("error").textContent = message;
  $("submit").disabled = false;
}
async function send(path, data) {
  return fetch("/api/admin/" + path, {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
$("login").onsubmit = async (e) => {
  e.preventDefault();
  if ($("submit").disabled) return;
  $("submit").disabled = true;
  $("error").textContent = "";
  const serial = ++revision;
  try {
    const pending = send("login", {
      username: $("username").value,
      password: $("password").value,
    });
    $("password").value = "";
    const res = await pending;
    if (serial !== revision) return;
    if (!res.ok) {
      const result = await res.json().catch(() => ({}));
      if (serial === revision)
        signIn(result.error || "Sign-in unavailable. Check database setup.");
      return;
    }
    $("login").reset();
    await load();
  } catch {
    if (serial === revision) signIn("Could not reach SAQVEN. Try again.");
  }
};
async function load() {
  const serial = ++revision;
  clear();
  $("notice").textContent = "Checking session…";
  try {
    const r = await fetch("/api/admin", { cache: "no-store" });
    if (serial !== revision) return;
    if (r.status === 403) return signIn();
    if (!r.ok) throw Error();
    const { counts, log, paused, expires } = await r.json();
    if (serial !== revision) return;
    const remaining =
      expires - (Date.parse(r.headers.get("date")) || Date.now());
    if (!Number.isFinite(remaining) || remaining <= 0)
      return signIn("Your session expired.");
    expiry = setTimeout(
      () => signIn("Your session expired. Please sign in again."),
      Math.min(900000, remaining),
    );
    $("notice").textContent = "";
    $("dashboard").hidden = false;
    button("Refresh", load);
    for (const feature of ["ai", "publishing"]) {
      const label =
        (paused[feature] ? "Resume " : "Pause ") +
        (feature === "ai" ? "AI" : "publishing");
      button(label, async () => {
        if (!confirm(label + " for this entire studio?")) return;
        try {
          const response = await send("control", {
            feature,
            paused: !paused[feature],
          });
          if (serial !== revision) return;
          if (response.status === 403) return signIn("Please sign in again.");
          if (!response.ok) throw Error();
          await load();
        } catch {
          if (serial === revision)
            $("notice").textContent =
              "Change failed. Refresh and check the current setting.";
        }
      });
    }
    button("Sign out", async () => {
      ++revision;
      clear();
      try {
        const res = await send("logout", {});
        if (!res.ok) throw Error();
        signIn();
      } catch {
        signIn(
          "Sign-out could not be confirmed. Reload and retry before leaving this device.",
        );
      }
    });
    for (const [key, label] of Object.entries(labels)) {
      const card = document.createElement("section"),
        heading = document.createElement("small"),
        value = document.createElement("h3");
      heading.textContent = label;
      value.textContent = Number(counts[key]).toLocaleString();
      card.append(heading, value);
      $("numbers").append(card);
    }
    for (const item of log) {
      const li = document.createElement("li");
      li.textContent =
        new Date(item.created).toLocaleString() + " · " + item.event;
      $("log").append(li);
    }
  } catch {
    if (serial === revision)
      signIn("Dashboard unavailable. Check your database setup.");
  }
}
window.addEventListener("pagehide", () => {
  revision++;
  clear();
});
window.addEventListener("pageshow", load);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !$("dashboard").hidden) load();
});
