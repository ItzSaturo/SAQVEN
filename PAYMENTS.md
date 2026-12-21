# Payments setup

SAQVEN 9 supports payment intent configuration without storing merchant secrets in projects.

## Generated stores

In Studio, type `Add Razorpay checkout` or `Add Razorpay checkout in INR`. SAQVEN adds a cart checkout scaffold and exports `payments.js`. The browser sends cart details to `/api/payment/order`. That endpoint must be implemented by the site owner on a trusted server. It should create a Razorpay order with a server-side secret and return only `key_id`, `order_id`, `amount`, `currency` and an optional `verify_endpoint`. The verify endpoint must validate the Razorpay signature on the server before marking an order paid.

The generated site remains in test mode until the owner changes the server configuration. Never place a Razorpay key secret in HTML, JavaScript, chat or GitHub. Never trust amount or product data from the browser. Recalculate the amount on the server from a server-side catalog.

## SAQVEN premium plans

The pricing page now has plan controls. They call `/api/billing/order` and show a setup message when that endpoint is absent. This repository does not include a live merchant account, webhook verifier or subscription database. Those require your chosen payment provider account and business configuration. Add them behind a Worker route with D1 records for customers, plans, orders, payment events and entitlements.

## Recommended server routes

- `POST /api/payment/order` for generated store orders
- `POST /api/payment/verify` for generated store signature verification
- `POST /api/billing/order` for SAQVEN plan orders
- `POST /api/billing/webhook` for provider events
- `GET /api/billing/me` for the signed-in entitlement

The default UI deliberately reports an unconfigured endpoint instead of pretending that a payment succeeded.

## YOUPI premium checkout

SAQVEN supports the YouPI package for premium-plan checkout. The Worker creates a fixed-price INR order server-side, returns only the checkout URL, and accepts `/api/billing/webhook` after verifying the YouPI HMAC signature. A valid SUCCESS event records the sale and activates the selected plan for 30 days.

Configure these as Worker secrets. Never put them in `dist`, browser code or GitHub.

```text
YOUPI_API_URL=https://your-youpi-api-host
YOUPI_MERCHANT_ID=your-merchant-id
YOUPI_MERCHANT_API_KEY=your-merchant-api-key
YOUPI_WEBHOOK_SECRET=your-webhook-secret
```

Set the YouPI webhook URL to `https://<your-saqven-domain>/api/billing/webhook`. Configure YouPI allowed return and frame origins to the exact SAQVEN HTTPS origin. A browser redirect alone never activates a plan.
