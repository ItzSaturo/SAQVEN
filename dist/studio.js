let account = { enabled: [], user: null },
  audioContext;
function chime() {
  if (localStorage.sound !== "yes" || !window.AudioContext) return;
  try {
    audioContext ??= new AudioContext();
    let c = audioContext;
    for (let [freq, delay] of [
      [523, 0],
      [784, 0.067],
    ]) {
      let o = c.createOscillator(),
        g = c.createGain(),
        t = c.currentTime + delay;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.033, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.23);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 0.25);
    }
  } catch {}
}
async function plans() {
  const region = await currencyReady;
  dialog(
    "Monthly plans · " + region.unit,
    "<div class=tiers>" +
      offerCards(region) +
      "</div><p>Paid plans are estimates. No checkout or charge.</p>",
  );
}
function profile() {
  let u = account.user;
  dialog(
    u ? "Your workspace" : "Sign in or create an account",
    `<p>${u ? esc(u.name) + " · " + esc(u.provider) + " · Account ID " + esc(u.id) : "Your first sign-in creates a Free account. Classic projects stay in this browser. Back up guest projects before switching workspaces."}</p>` +
      (u
        ? '<form action="/auth/logout" method="post"><button>Sign out</button></form>'
        : "<button class=provider id=passlogin>Sign in with a passkey</button><button class=provider id=passcreate>Create account with a passkey</button><p id=passmsg role=status>Save your passkey securely. Losing it can prevent access.</p>" +
          ["Google", "GitHub"]
            .map((n) =>
              account.enabled.includes(n.toLowerCase())
                ? '<a class=provider href="/auth/' +
                  n.toLowerCase() +
                  '/start">Continue with ' +
                  n +
                  " →</a>"
                : "",
            )
            .join("")) +
      `<hr><div class=row><b>Free workspace</b><i></i><button data-sq="plans">View plans</button></div><div class=row>Studio sounds<i></i><button id=audio></button></div><p>AI connection · ${account.ai ? "Configured" : "Unavailable"}</p>`,
  );
  if (!u) {
    if (!account.enabled.includes("google")) {
      const help = document.createElement("p");
      help.textContent = account.offline
        ? "Account service unavailable. Local editing is available."
        : "Google sign-in is not configured on this deployment.";
      $("passmsg").after(help);
    }
    for (const [id, kind] of [
      ["passcreate", "register"],
      ["passlogin", "login"],
    ]) {
      $(id).onclick = async () => {
        const msg = $("passmsg");
        const post = async (response) => {
          const r = await fetch("/auth/passkey", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ kind, response }),
          });
          if (!r.ok) throw Error();
          return r.json();
        };
        try {
          msg.textContent = "Follow your device prompt…";
          const optionsJSON = await post();
          const action =
            kind === "register" ? "startRegistration" : "startAuthentication";
          const credential = await SimpleWebAuthnBrowser[action]({
            optionsJSON,
          });
          await post(credential);
          location.replace("/studio");
        } catch (e) {
          msg.textContent =
            "Passkey sign-in failed. Check your device screen lock and site address. Site owners can check /api/health for database errors.";
        }
      };
    }
  }
  function soundLabel() {
    $("audio").textContent = localStorage.sound === "yes" ? "On" : "Off";
  }
  soundLabel();
  $("audio").onclick = () => {
    localStorage.sound = localStorage.sound === "yes" ? "no" : "yes";
    soundLabel();
    chime();
  };
}
async function init() {
  try {
    let r = await fetch("/api/account", { cache: "no-store" });
    if (!r.ok) throw Error();
    account = await r.json();
  } catch {
    account = { enabled: [], user: null, offline: true };
  }
  $("login").textContent = account.user?.name.slice(0, 12) || "Sign in";
  fetch("/api/visit", { method: "POST" }).catch(() => {});
  if (account.ai && (account.local || account.user))
    $("engine").selectedIndex = 1;
  else
    $("engine").options[1].textContent = account.ai
      ? "AI · sign in"
      : "AI · setup needed";
  openStorage(account.user?.id || "local");
  if (location.hash.startsWith("#auth-error")) {
    const reason = {
      "#auth-error-client":
        "OAuth client rejected. The site owner should check the client ID and secret belong to the same web client.",
      "#auth-error-grant":
        "Sign-in code rejected. Close other sign-in tabs and start again from Studio.",
      "#auth-error-redirect":
        "Callback address rejected. The site owner should check the exact HTTPS redirect URI.",
      "#auth-error-request":
        "The provider rejected the token request format. Contact the site owner.",
      "#auth-error-busy": "Sign-in provider busy. Please try again later.",
      "#auth-error-network":
        "The server could not reach the sign-in provider. Try again in a moment.",
      "#auth-error-token":
        "Sign-in failed during authorization. Check the OAuth credentials and redirect address.",
      "#auth-error-profile":
        "The provider could not return your profile. Retry sign-in.",
      "#auth-error-database":
        "Sign-in reached SAQVEN but the account database failed. Check /api/health.",
    }[location.hash];
    history.replaceState(null, "", "/studio");
    setTimeout(
      () =>
        fail(
          reason || "Sign-in was cancelled or expired. Try signing in again.",
        ),
      500,
    );
  }
}
function question(title, value, action) {
  return new Promise((resolve) => {
    dialog(
      title,
      (value === null
        ? ""
        : '<input maxlength=120 id=answer value="' + esc(value) + '">') +
        '<div class=row><button data-sq="close">Cancel</button><button class=prime id=okay>' +
        action +
        "</button></div>",
    );
    D.addEventListener("close", () => resolve(null), { once: true });
    $("okay").onclick = () => {
      resolve(value === null ? true : $("answer").value);
      D.close();
    };
    if ($("answer")) {
      $("answer").select();
      $("answer").onkeydown = (e) => {
        if (e.key === "Enter" && !e.isComposing) $("okay").click();
      };
    }
  });
}
