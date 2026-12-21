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
async function load() {
  for (const id of ["numbers", "tools", "log"]) $(id).replaceChildren();
  try {
    const r = await fetch("/api/admin", { cache: "no-store" });
    if (!r.ok) throw Error();
    const { counts, log, paused } = await r.json();
    $("notice").textContent =
      "Daily totals use UTC. Visitor counts are estimates. Pausing a feature blocks new requests. Resuming respects the Worker configuration.";
    button("Refresh", load);
    for (const feature of ["ai", "publishing"]) {
      const label =
        (paused[feature] ? "Resume " : "Pause ") +
        (feature === "ai" ? "AI" : feature);
      button(label, async () => {
        if (!confirm(label + " for this entire studio?")) return;
        try {
          const res = await fetch("/api/admin/control", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ feature, paused: !paused[feature] }),
          });
          if (!res.ok) throw Error();
          await load();
        } catch {
          $("notice").textContent =
            "Change failed. Refresh and check your session.";
        }
      });
    }
    button("Sign out", async () => {
      await fetch("/auth/logout", { method: "POST" });
      location.replace("/");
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
    $("notice").textContent =
      "Restricted dashboard. Sign in again with the configured owner account. Owner access expires 15 minutes after sign-in.";
  }
}
window.addEventListener("pageshow", load);
