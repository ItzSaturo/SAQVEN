# Verification record

Node 24 checks use npm run build and npm test. They cover AI output parsing, chat actions, authentication, administrator access, usage, publishing requests, Worker routing, passkey options and cleanup. Provider responses use fixtures. The launcher was exercised twice with simulated CLI and network responses to check reuse of the same deployment identity.

Chromium checks use Python Playwright and local Node. Run tests/passkey.py, publish.py, market.py, chat.py, experience.py and browser.py individually from the project root with CHROME_PATH pointing to Chromium. Use a disposable local database. Passkey tests use a virtual CTAP2 authenticator. All six passed locally.

Wrangler bundled with npm run check:cloudflare and accepted the schema in local D1. The local Wrangler HTTP server hit a system network interface restriction. Worker route checks used Node and SQLite with a test assets binding. Public D1, live AI, external OAuth, GitHub writes, custom domains, actual Cloudflare uploads and the Windows batch environment have not been verified. The operator must verify the live hostname before inviting users.
