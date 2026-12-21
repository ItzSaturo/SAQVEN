const intro = document.querySelector("#intro");
function closeIntro() {
  intro.hidden = true;
  try {
    sessionStorage.setItem("sq18-intro", "1");
  } catch {}
}
let seen = false;
try {
  seen = sessionStorage.getItem("sq18-intro");
} catch {}
if (seen || matchMedia("(prefers-reduced-motion: reduce)").matches)
  closeIntro();
else setTimeout(closeIntro, 1350);
document.querySelector("#skip").onclick = closeIntro;
fetch("/api/visit", { method: "POST" }).catch(() => {});
const idea = document.querySelector("#idea");
document.querySelectorAll(".suggestions button").forEach(
  (b) =>
    (b.onclick = () => {
      idea.value = "Create a " + b.textContent.toLowerCase() + " website";
      idea.focus();
    }),
);
document.querySelector("#brief").onsubmit = (e) => {
  e.preventDefault();
  if (!idea.value.trim()) return;
  sessionStorage.setItem("sq18-brief", idea.value.trim());
  location.href = "/builder";
};
