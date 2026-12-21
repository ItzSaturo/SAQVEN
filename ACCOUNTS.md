# Accounts and owner access

Use /studio on the final HTTPS origin. Create a passkey with a browser that supports discoverable credentials and user verification. One passkey per account is supported. No reset or account merging is provided. Keep a synced or backed-up passkey. A change of hostname can prevent sign-in. Browser projects do not sync.

For administrator access follow the V19.1 instructions in README.md. Configure ADMIN_LOGIN_USR and ADMIN_LOGIN_PS as separate Worker secrets. Open /meow and use the administrator form. The legacy ADMIN_ACCOUNT_ID and Studio accounts cannot authorize admin requests.

Google and GitHub login are optional. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET or GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the Worker. Use secrets for private values. Register the exact HTTPS origin plus /auth/github/callback or /auth/google/callback with the provider. Unconfigured providers are hidden. Each provider creates a separate account. Never add keys to dist or commit .env.
