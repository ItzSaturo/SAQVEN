function encoded(bytes) {
  let data = "";
  for (let i = 0; i < bytes.length; i += 16384)
    data += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(data);
}
async function sendRelease(action, request, approval) {
  const response = await fetch("/api/release", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, request, approval }),
  });
  const result = await response.json();
  return result;
}
function publish(command = "") {
if(!account.local&&!account.user)return profile()
if(account.releases===false)return dialog('Export website','<p>Connected publishing is unavailable. Download the complete static website.</p><button class=prime data-sq="export">Export ZIP</button>')

  const revision = p.at + 1,
    stamp = p.stamp,
    site = current();
  const concerns=auditSite(site,files(site))
  const gh = /github/i.test(command),
    cf = /cloudflare|host|domain/i.test(command) || !gh;
  dialog(
    "Publish · v" + revision,
    `<b>${esc(p.name)}</b><details open><summary>Site checks · ${concerns.length} to review</summary><p>Both pages and local file references checked. Test outside destinations separately.</p>${concerns.map(x=>"<p>"+esc(x)+"</p>").join("")}</details><p>Connect for this release only. Use scoped tokens here, never in chat. SAQVEN sends them to this server for provider requests. It does not save them.</p>
<form id=connect autocomplete=off>
<label><input type=checkbox id=gh> GitHub · new branch</label>
<fieldset id=gitFields><label>Initialized repository<input placeholder="owner/repository" id=repo></label><label>Fine-grained token · repository contents write<input type=password autocomplete=off id=gitKey></label></fieldset>
<label><input type=checkbox id=cf> Cloudflare · new public website</label>
<fieldset id=cloudFields><p><a target=_blank rel=noopener href="https://dash.cloudflare.com/sign-up">Create a Cloudflare account</a> or use an existing account. Your token is used for this release only.</p><label>Account ID<input id=accountId placeholder="32-character account ID"></label><label>API token · Workers Scripts edit<input type=password autocomplete=off id=cloudKey></label>
<details><summary>Connect an unused hostname (optional)</summary><p>Requires an active Cloudflare zone in this account, zone and DNS read access, and domain management permission. Existing DNS records block this operation.</p>
<label>Hostname<input id=domain placeholder="www.example.com"></label><label>Zone ID<input id=zone></label></details></fieldset>
<details><summary>Cloudflare setup checklist</summary><ol><li>Sign in or create your Cloudflare account.</li><li>Open Workers & Pages and copy your Account ID.</li><li>Create a scoped API token with Workers Scripts edit.</li><li>Paste both values here and use Check connections.</li></ol></details><button class=prime id=check>Check connections</button>
</form><p id=releaseStatus role=status></p><div id=confirm></div><hr><button data-sq="export">Download ZIP</button><small> Also works with manual static hosts.</small>`,
  );
  const form = $("connect"),
    status = $("releaseStatus"),
    confirm = $("confirm");
  $("gh").checked = gh;
  $("cf").checked = cf;
  const sync = () => {
    for (const [toggle, group] of [
      ["gh", "gitFields"],
      ["cf", "cloudFields"],
    ]) {
      $(group).hidden = $(group).disabled = !$(toggle).checked;
    }
    confirm.replaceChildren();
    status.textContent = "";
  };
  form.oninput = sync;
  sync();
  D.addEventListener(
    "close",
    () => {
      form.reset();
      confirm.replaceChildren();
    },
    { once: true },
  );
  function receipt(r) {
    if (!r) return;
    for (let [url, label] of [
      [r.git, "Open GitHub branch"],
      [
        r.url,
        r.verified
          ? "Homepage verified · Open site"
          : "Deployment submitted · Check URL",
      ],
    ]) {
      if (!url) continue;
      let a = document.createElement("a");
      a.className = "provider";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.href = url;
      a.textContent = label + " ↗";
      confirm.append(a);
    }
    if (r.hostname)
      confirm.append(
        "Domain association submitted for " +
          r.hostname +
          ". DNS and certificate status unverified.",
      );
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!$("gh").checked && !$("cf").checked) {
      status.textContent = "Choose a destination.";
      return;
    }
    let request = { revision, assets: {} };
    if ($("gh").checked)
      request.github = {
        repo: $("repo").value.trim(),
        token: $("gitKey").value.trim(),
      };
    if ($("cf").checked)
      request.cloud = {
        account: $("accountId").value.trim(),
        token: $("cloudKey").value.trim(),
        zone: $("zone").value.trim(),
        domain: $("domain").value.trim().toLowerCase(),
      };
    form.inert = true;
    status.textContent = "Checking access and preparing files…";
    confirm.replaceChildren();
    try {
      for (const [name, data] of Object.entries(files(site)))
        request.assets[name] = encoded(
          /\.(webp|jpg)$/.test(name) ? await bytes(data) : fflate.strToU8(data),
        );
      if (!D.open || !form.isConnected) return;
      const r = await sendRelease("review", request);
      if (!D.open || !form.isConnected) return;
      if (r.error) {
        status.textContent = r.error;
        return;
      }
      status.textContent =
        "Review v" +
        revision +
        " · " +
        r.files +
        " generated files. Approval expires in five minutes.";
      confirm.innerHTML =
        (request.github
          ? "<p>" +
            esc(r.visibility) +
            " repository · " +
            esc(request.github.repo) +
            "<br>New branch " +
            esc(r.branch) +
            ". Repository automation may run.</p>"
          : "") +
        (request.cloud
          ? "<p>Public · " +
            esc(r.branch + "." + r.sub + ".workers.dev") +
            "</p>"
          : "") +
        (r.domain
          ? "<p>Also attach " +
            esc(r.domain) +
            " to this Worker. This changes DNS routing.</p>"
          : "") +
        "<p>Provider limits and charges may apply. No plan or domain is purchased.</p><button class=prime id=approve>Approve " +
        (request.cloud ? "public deployment" : "GitHub upload") +
        "</button>";
      $("approve").onclick = async () => {
        if (stamp !== p.stamp) {
          sync();
          status.textContent = "Project changed. Check again.";
          return;
        }
        form.hidden = true;
        form.reset();
        confirm.replaceChildren();
        status.textContent = "Submitting… Keep this window open.";
        try {
          const result = await sendRelease("publish", request, r.approval);
          status.textContent =
            result.error ||
            (result.receipt.url
              ? "Cloudflare accepted the deployment."
              : "Branch created. Hosting was not requested.");
          receipt(result.receipt);
        } catch {
          status.textContent =
            "Outcome unknown. Check your provider before retrying.";
        } finally {
          request = null;
        }
      };
    } catch {
      status.textContent =
        "Connection check failed. Verify your network and access.";
    } finally {
      form.inert = false;
    }
  };
}
