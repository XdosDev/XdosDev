# Xdosdev shop template

The starting point for every "Online shop" project. The builder copies this template into the
project's E2B sandbox and the AI agent edits it — it never writes a site from nothing.

- Front end: Vite + React + Tailwind (`src/`)
- API: Hono on Cloudflare Workers (`worker/index.ts`), under `/api/*`
- Database: Cloudflare D1 (`migrations/`), one database per published project
- Business details: `shared/site.config.json` (validated by `shared/site-config.ts`)

Prices are integers in kobo. Checkout totals are always computed on the server.

## Run locally

```bash
npm install               # also generates Worker types
npm run db:migrate:local   # creates the local D1 tables
npm run dev                # http://localhost:5173 — front end and /api together
```

## Status (Day 1)

Built: site config, catalogue API (`GET /api/products`, `GET /api/products/:slug`, paginated),
catalogue page with loading / empty / error states, WhatsApp chat button when a number is set.

Coming on Day 3: cart, Paystack checkout with server-side verification, WhatsApp order button,
NDPC privacy notice page, product photos in R2.
