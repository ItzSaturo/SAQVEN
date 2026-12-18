# SAQVEN 7 release guide

Open the studio and generate a project. Check copy, sample products, images and rights. Type “deploy to Cloudflare”, “push to GitHub” or “deploy to GitHub and Cloudflare”. The Publish button opens the same panel. Deployment requests are handled directly by application code before chat can send them to a model. Use the password fields only. Never paste credentials into a chat, project or repository.

## Access and consent

Use a trusted local server or reviewed HTTPS instance only. Use short-lived, limited access tokens for the destinations you control. A connection lasts for one review and upload. Credentials pass through the SAQVEN server for API calls. They are not stored in the project database or included in exports. Avoid request-body logging at proxies. Close the dialog to discard the connection. Revoke tokens with the provider when finished. GitHub profile sign-in grants no repository access.

On loopback, the operator can use Publish without registration. On a hosted instance, sign-in and ENABLE_RELEASES=yes are both required. Apply the complete schema.sql, including releases, to the bound D1 database. The supplied configuration enables publishing for signed-in users. Set ENABLE_RELEASES to no in wrangler.jsonc to disable it. Limit initial access to trusted testers pending an independent review. Keep the local server on loopback.

## Destinations

- GitHub requires an initialized repository (for example with a README), owner/repository and a fine-grained token limited to that repository with Contents read and write. Review checks default branch access. The integration writes generated static files in one independent root commit on a new branch. Existing branches and history stay unchanged. Branch creation can trigger repository automation. A branch alone does not host a website.
- Cloudflare requires a Workers account with an existing workers.dev subdomain, account ID and a restricted API token with Workers Scripts edit access. An approved upload creates a unique public assets-only Worker. Each release gets a new name. Old releases stay online until removed by the owner. The server compares the public homepage bytes with the approved version. A pending check means that the upload was accepted but public content is unverified.
- Optional hostname attachment requires a separately owned, unused hostname on an active Cloudflare zone in the same account. Specify the hostname and zone ID. Access must permit zone and DNS reads and Workers domain attachment. Confirm that this is the intended DNS change. Existing records or an existing Worker association block the release. This is for first attachment, not replacement of a live hostname. Domain registration, registrar changes, purchases, auto-renewal, TLS verification, rollback and production cutover are outside this build.

A release includes the selected structured revision only. Manual source copies remain separate. Up to 24 static files and a 16 MB encoded request are supported. Use ZIP export for larger projects. Account and provider limits apply. Review is valid for five minutes. It binds the file bytes, provider settings, credentials and revision. Each approval can be consumed once. Publication is not atomic across providers. GitHub runs first. If a request times out or partially succeeds, check the accounts for the reviewed branch and Worker name before starting a new release. A closing browser cannot cancel an upload already submitted.

## Regional prices

The Worker reads request.cf.country and does not cache the region endpoint. IN selects Indian pricing. Other known codes select USD. On loopback, SAQVEN_COUNTRY in the server environment can simulate a two-letter country. If unavailable, the browser's Kolkata or Calcutta time zone selects INR, otherwise USD. This fallback is approximate. The schedule is an offer preview, not a currency conversion or billing control. Store catalog prices and admin revenue retain their own accounting units.

## API references

- https://developers.cloudflare.com/workers/static-assets/direct-upload/
- https://developers.cloudflare.com/api/workers/domains/methods/update/
- https://developers.cloudflare.com/api/workers/legacy/scripts/subdomain/methods/create/
- https://developers.cloudflare.com/workers/runtime-apis/request/
- https://docs.github.com/en/rest/git/blobs
- https://docs.github.com/en/rest/git/trees
- https://docs.github.com/en/rest/git/commits
- https://docs.github.com/en/rest/git/refs
