# Accounts and owner access

Use /studio on the final HTTPS origin. Create a passkey with a browser that supports discoverable credentials and user verification. One passkey per account is supported. No reset or account merging is provided. Keep a synced or backed-up passkey. A change of hostname can prevent sign-in. Browser projects do not sync.

For owner access, sign in yourself, open /api/account on that same origin and copy your own user.id. Set ADMIN_ACCOUNT_ID on that Worker to the exact ID and deploy the variable change. Open /meow in the signed-in browser. Check in a private window that /api/admin returns 403. No default password is installed. The counts estimate browsers and views. Sales are not collected.

Google and GitHub login are optional. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET or GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the Worker. Use secrets for private values. Register the exact HTTPS origin plus /auth/github/callback or /auth/google/callback with the provider. Unconfigured providers are hidden. Each provider creates a separate account. Never add keys to dist or commit .env.
