# V19.1 defensive review

This package was developed from V19 for a controlled rollout. The checks below are engineering checks on local fixtures. They do not certify the live service or establish that all risks are resolved.

| Boundary | Implemented controls | Remaining launch checks |
| --- | --- | --- |
| Worker and assets | Canonical HTTPS origin, same-origin POST guard, restricted asset names, no-store for API and auth, framing blocked, scripts constrained by source plus a hash or per-response nonce | Validate custom domain, redirects, real CDN headers, Worker settings and preview URL policy |
| Sign-in | OAuth state and PKCE, one-use passkey challenges, user verification, hashed seven-day session tokens, Secure HttpOnly cookies on HTTPS, POST logout, throttled starts | Verify real Google audience, exact callback URIs, account recovery, logout across devices and two separate accounts |
| Owner | Separate Worker secrets, fixed-size constant-time credential comparison, no SQL credential lookup, isolated 15-minute admin cookie, rate limits on sign-in and changes, bound D1 session lookups and operation log | Protect the owner identity and Cloudflare account with MFA. Audit secret access and monitor denied operations |
| Project storage | Bound SQL values, owner-scoped reads and writes, expected revision checks, transactional history, size and count caps | Test restored data on staging. Monitor D1 size including history, query cost and cleanup. No in-app data encryption or automatic full account deletion |
| Builder | Typed output, character escaping, limited styles, embedded raster images, isolated preview with controlled messages, local draft preservation | Review generated text and image rights. No guarantee of correct claims, private local storage or safe arbitrary user scripts |
| Usage | Shared conditional daily reservation across both hosted AI routes, per-account allowance, bounded retries, provider errors and owner pause | Rate limits are application controls. Configure edge abuse limits, monitor D1 writes and provider spending. AI can still consume resources on failed or timed-out attempts |
| Publishing | Authenticated review and approval, expiring digest-bound request, single-use claim, static path list, server-side provider destinations, manual confirmation | Provider tests use mocks. Review and publish send the token to the Worker. Keep request bodies out of telemetry. Classic can pair GitHub and Cloudflare. Separate provider operations may partially succeed |
| Billing | Hosted billing and store payment APIs return unavailable | Legacy client examples remain. Keep credentials unset and billing off |
| Backup and release | Fresh clone, stage manifest, verify DB identity, export before schema, explicit migration and push prompts, no history rewrite | Check the live binding yourself. Export is plaintext. Review the actual staged diff and existing automation. Never share the backups directory |

## Local verification

- npm run build and npm test cover routing, auth fixtures, project access, stale saves, recovery, quotas, provider request contracts, owner authorization, security headers and isolated Git staging. The admin tests cover credential configuration, ordinary accounts denied, quote-bearing input, rotation, expiration, logout and throttling. The Git test uses a temporary repository nested inside another, with no live remote traffic.
- The V9, V18 and V19 SQL schemas were loaded separately in memory with sample records. Applying V19.1 twice preserved those records and passed SQLite integrity checks. The V19.1 migration marker is 1901. No production data was used.
- Chromium exercised the two editors, preview navigation, mobile widths, ZIP downloads, saved revision restore, virtual passkey creation, logout and sign-in. Local HTML uses the same Worker header code as the hosted app. The browser runs on loopback. Actual production cookies and third-party flows still need HTTPS staging checks.
- Run tests/admin_browser.py, tests/passkey.py and tests/browser.py separately from the project root with Python Playwright and Chromium installed, using CHROME_PATH if needed. These three tests start their own local server. Run tests/v18browser.py with npm start already running. These optional browser tests create local development data. Additional legacy scripts cover older releases and are outside the V19 acceptance suite.
- Wrangler deploy --dry-run checks bundling and declared bindings. A dry run neither uploads the Worker nor verifies cloud access. No live GitHub, D1, DNS, external OAuth, inference or hosting-provider deployment was performed.

## Operational checks

Use a staging Worker and a separate database to repeat the flows with test accounts. Verify access separation, successful database backups and restores, sign-in callbacks, the owner pause switches and a complete test deployment. Record real provider costs and limits. Review privacy obligations, tenant data retention, incident response, account recovery and abuse controls before broad public access. Keep the previous Worker version and private backups available.

Cloudflare references include [D1 commands](https://developers.cloudflare.com/d1/wrangler-commands/), [D1 database operations](https://developers.cloudflare.com/d1/worker-api/d1-database/) and [Worker secrets](https://developers.cloudflare.com/workers/configuration/secrets/).
