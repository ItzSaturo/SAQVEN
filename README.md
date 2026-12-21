# SAQVEN V19.1

The main app is a Cloudflare Worker with static assets, D1 and Workers AI. The default upgrade targets ItzSaturo/SAQVEN on main and the saqven-online Worker. Billing remains paused. This is a release candidate. This guide supersedes the older version notes in this folder.

## Upgrade the existing site from Windows

Install Node.js 24 with npm, and Git for Windows. Use an account with write access to the repository and permission to manage the intended Worker and D1. Review the current GitHub main branch, any automated deployments and your Cloudflare settings before proceeding. This package comes from the V19 archive. It will replace files with matching paths, including any changes made separately to those files since then. Review the staged differences before pushing. Keep your old local projects and uncommitted changes.

Use a new folder in PowerShell 5.1. The ZIP expands directly into the destination.

```powershell
$ErrorActionPreference = 'Stop'
$dir = 'C:\Users\NA\Music\SAQVEN-V19.1'
if (Test-Path -LiteralPath $dir) { throw 'Choose a fresh destination folder.' }
Expand-Archive -LiteralPath 'C:\Users\NA\Downloads\SAQVEN-V19.1.zip' -DestinationPath $dir
Set-Location -LiteralPath $dir
node --version
git --version
npm.cmd ci --include=dev --ignore-scripts
if ($LASTEXITCODE) { throw 'Dependency install failed' }
npm.cmd run build
if ($LASTEXITCODE) { throw 'Build failed' }
npm.cmd test
if ($LASTEXITCODE) { throw 'Local checks failed' }
npx.cmd wrangler login
if ($LASTEXITCODE) { throw 'Cloudflare login failed' }
node .\upgrade.mjs
```

The GitHub login prompt can appear when cloning or pushing. Check that it is the correct GitHub identity. A 403 means you should review the saved GitHub credentials in Windows Credential Manager and your repository permissions. Never paste credentials into a URL or commit them.

1. The helper clones https://github.com/ItzSaturo/SAQVEN.git into a new checkout-* directory under the extraction folder. All changes are staged by filename using release-files.json. It checks the repository root, main branch and origin. It skips the Windows profile repository. Never run git add -A, reset or push in the parent folder.
2. In Cloudflare, open the existing saqven-online Worker, inspect its DB binding, and match the database name and UUID with the displayed list. You can find the UUID on the D1 database overview. Paste the full UUID into the terminal. Stop if you cannot verify the match. The bundled all-zero UUID is a placeholder. The helper only fills the clone's configuration.
3. Confirm the displayed URL is the actual canonical Worker origin. The fallback is https://saqven-online.itspyschopath.workers.dev with no trailing slash. For a different canonical domain and no origin in Git, set $env:SAQVEN_ORIGIN in PowerShell before starting the helper. Existing configured origins take precedence. Check your existing settings for dashboard-only variables and custom triggers. The helper expects the standard single-binding SAQVEN configuration in strict JSON. Merge nonstandard JSONC, multiple environments, custom assets or build steps by hand after review. It refuses several known mismatches.
4. The helper reads the current database structure and runs a Wrangler dry run. Type MIGRATE to export the database to the separate backups directory and apply schema.sql. Keep this private SQL file encrypted and out of Git, chat and public storage. The script checks a successful nonempty export and queries migration 1901 and key columns. A nonempty export still needs a restore drill before you depend on it.
5. Use the printed git -C command in a second PowerShell window to inspect the staged changes. Check wrangler.jsonc, credentials, Cloudflare account, generated branch and settings. Only type PUSH to approve committing and pushing main. For a connected Workers Build, press Enter at the last prompt. If Git deployment is disabled, type DEPLOY to upload directly with Wrangler. Use only one deployment route.
6. With Workers Builds use the repository root, npm run build and npx wrangler deploy --keep-vars. This app requires Worker bindings. Use Node 24. Never set the deploy command to a slash. Keep account secrets on the Worker. Existing Cloudflare variables declared in your config override same-named dashboard values. Verify them after deployment.

## Confirm it worked

```powershell
$site = 'https://saqven-online.itspyschopath.workers.dev'
Invoke-RestMethod "$site/api/health"
```

Expect ok true, database ready, version 19.1.0 and patch studio-19.1. The ai and google flags indicate configuration only. Check the actual production URL before use. Test passkey registration, logout, return login, save twice, History, Trash and Restore. Use a harmless two-page prompt to test Workers AI, then export and open index.html. A health response alone cannot demonstrate inference, OAuth or successful publishing.

## Recovery

- If cloning or preflight fails, resolve the cause and rerun node .\upgrade.mjs in the extraction folder. Each attempt gets a separate checkout. The helper never force-pushes. Keep any partially completed checkouts until you verify the remote.
- If a push stops with HTTP 408 or a connection reset, run the following from the exact checkout-* directory printed by the helper. Check the printed root first. If the local and remote hashes match, skip the push. If the remote has advanced, review the changes and reapply from a fresh clone. For protected main, use a feature branch and a pull request.

```powershell
git rev-parse --show-toplevel
git remote get-url origin
git rev-parse HEAD
git ls-remote origin refs/heads/main
# Only retry a pending, reviewed commit when the remote has not advanced
git -c http.version=HTTP/1.1 push -u origin main
```

- If a deployment fails, inspect the Worker deployment logs, selected commit, DB binding, AI binding and secrets. Roll back to a known working Worker version if needed. The schema is additive, so leave new tables in place for an application rollback. Never import a dump over live data as a routine rollback. Restore privately to a separate database first and check integrity, row counts, project versions and recent writes before switching any binding. A restore can revive old sessions. Revoke sessions on a restored copy before opening access.
- The separate Deploy-Online.cmd and deploy.mjs launcher is for a new disposable installation, with its own database and Worker. Do not use it to update saqven-online.

## Administrator setup after deployment

1. Check /api/health. Expect database ready. Run the included upgrade helper as described above to apply schema.sql to the verified existing DB before deploying. The update adds admin_sessions and the migration 1901 marker. The schema now expects 16 tables. If the helper cannot find the existing accounts, sessions and usage tables, stop and verify the DB binding. Never initialize a new database over a working installation.
2. In Cloudflare open Workers & Pages, select saqven-online in production, then Settings → Variables and Secrets → Add. Choose Secret for both entries. Set ADMIN_LOGIN_USR to a username of 1–128 characters without leading or trailing whitespace. Set ADMIN_LOGIN_PS to a unique random password, preferably 24 or more characters. The Worker enforces at least 16 characters after trimming and at most 256 UTF-16 units. Retain the original values in a password manager. Enter values without surrounding quotes.
3. Deploy the secret changes. Open /meow at your own canonical HTTPS origin. Sign in using those values. No Studio account is required. Remove the obsolete ADMIN_ACCOUNT_ID once you confirm the update. Do not put secrets in wrangler.jsonc, GitHub, public JS, screenshots or chat.
4. Five login attempts per IP per fixed five-minute window are allowed, including successful attempts. The HttpOnly cookie expires after 15 minutes, with server expiry checked on every request. Signing out deletes that session. Changing either credential invalidates prior cookie lookups under the new configuration. Avoid reverting to old credentials. For a suspected compromise, rotate both secrets and revoke all sessions by running DELETE FROM admin_sessions in the correct D1 console.
5. Admin sign-in is single-factor. Consider an additional identity check such as Cloudflare Access covering /meow, /admin.html and /api/admin* on a protected domain. Keep the Worker pinned to its canonical origin so alternate hostnames do not expose another route.

The login code is in admin-auth.mjs. It compares fixed-size credential digests in memory and binds session lookups as SQL parameters. Passwords are never inserted into SQL. The public login page is intentionally reachable. Server-side checks protect both data and operations. The login form stays locked out of the dashboard if secrets are absent, invalid or if D1 fails.

## Accounts and operations

- At /studio#login use a passkey, Google or GitHub. Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET through Worker secrets for the providers you enable. Register the exact HTTPS origin followed by /auth/google/callback or /auth/github/callback. Google org_internal means the provider audience is restricted. External access depends on Google's configuration and approvals.
- Administrator sign-in uses a dedicated form and separate server sessions. Follow the steps above before accessing /meow.
- Use /meow to pause new AI or publishing requests, review daily counts and see recent operation categories. ENABLE_AI and ENABLE_RELEASES must also permit a feature. Zero daily quotas block AI. Default caps are 5 attempts per signed-in user and 20 shared per UTC day. Retries consume attempts. Monitor actual Cloudflare usage and costs independently. Pausing cannot recall a request already accepted by a provider.
- Keep the daily cleanup trigger enabled. Check logs for failures. Cloud trash and associated history are eligible for removal after 30 days. Backups and browser drafts are independent. Account records, usage and existing transaction records have no automatic erasure policy. Define one before public rollout.

## Editor and deployment boundaries

Use /builder for a 1–24 page site. Local outlines use placeholders. AI planning and page refinements require a configured provider. Each refinement may use a retry. Refine all works sequentially in the current browser. A same-tab reload can resume progress if the prompt and page list still match. No durable job queue is running. Save project explicitly for cross-device persistence. The project limit is 50 including trash, with a 750,000-byte normalized document limit. History keeps five prior saved versions per project. Loading history creates a local draft. Save to create a new revision.

The renderer handles structured static pages. Source is viewable and exportable. Check copy, all links, image licenses, accessibility and contact addresses manually. No arbitrary full-stack app execution, automatic domain purchases, real checkout or generated backend forms are included. The Classic Studio at /studio has its own browser-local project format. Export before clearing site data or switching computers. Avoid shared browsers. Signing out does not erase local project data.

For generated sites the publish dialog offers GitHub branches, Cloudflare Workers, Netlify and Vercel. Test with throwaway destinations first. The service receives the scoped provider token during review and publish. Do not enter account-wide credentials. Verify the target and public visibility. Inspect the provider dashboard after an uncertain result before another attempt. Remove temporary tokens after use.

## Development

Use npm start after installing dependencies. Open http://localhost:4173 for loopback development. Local SQLite projects share a single development owner, and some operations bypass hosted authentication. Keep the server local. Never tunnel it to the internet. Optional development values are listed in .env.example. Use Start.cmd for a private .env. The production app uses the AI binding. Use npm run check:cloudflare for a bundle dry run.

See SECURITY-V19.md for the test scope, assumptions and remaining work. The V18 and earlier feature notes are historical.
