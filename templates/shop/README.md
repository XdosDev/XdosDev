# Xdosdev shop template

The starting point for every "Online shop" project. The builder copies this template into the
project's E2B sandbox and the AI agent edits it — it never writes a site from nothing.

- Front end: Vite + React + Tailwind (`src/`)
- API: Hono on Cloudflare Workers (`worker/index.ts`), under `/api/*`
- Database: Cloudflare D1 (`migrations/`), one database per published project
- Business details: `shared/site.config.json` (validated by `shared/site-config.ts`)
- Photos: Cloudflare R2 (binding `PHOTOS`), served at `/api/photos/<key>`. Owners upload them in the
  builder's Photos tab; use the address as a product's `image_url`.

Prices are integers in kobo. Checkout totals are always computed on the server.

## Run locally

```bash
npm install               # also generates Worker types
npm run db:migrate:local   # creates the local D1 tables
npm run dev                # http://localhost:5173 — front end and /api together
```

## Payments

Checkout uses Paystack. The Worker reads the shop's secret key from the Worker secret
`PAYSTACK_SECRET_KEY`, which Xdosdev sets when the site is published from the key the owner saved
(encrypted) in the builder. It is never in code, `site.config.json` or the live preview; without it
checkout shows "online payment is coming soon" and offers the WhatsApp order instead.

To try payments locally, copy `.dev.vars.example` to `.dev.vars` and put a Paystack **test** secret key in it.

| Route | What it does |
|---|---|
| `POST /api/cart/quote` | Prices a cart from the products table (stock, delivery fee, total) |
| `GET /api/checkout/status` | Whether online payment is on |
| `POST /api/checkout` | Validates the customer, re-prices the cart, saves a pending order, starts a Paystack payment for exactly that total |
| `GET /api/orders/:reference` | Public order summary (no contact details); re-checks a pending payment with Paystack |
| `POST /api/paystack/webhook` | Paystack payment notice; HMAC-SHA512 signature checked; order marked paid only for the exact amount in NGN; replays are no-ops |

Order statuses: `pending` → `paid`, or `failed`, or `needs_review` (amount didn't match).

## Status (Day 3)

Built: site config (+ `contactEmail`, `deliveryFeeKobo`), catalogue, cart (saved in the browser,
priced by the server), checkout with Paystack and server-side verification (webhook + verify on
return), order page, WhatsApp order button built from the priced cart, NDPA privacy notice page.

Product photos: served from R2 at `/api/photos/<key>` (uploaded in the builder, copied into the
preview's local R2; publish will copy them to the site's own bucket).

Not yet: the owner's product/order management screen (the AI edits products through migrations for
now), rate limiting on checkout.
