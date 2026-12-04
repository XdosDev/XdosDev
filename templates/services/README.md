# Xdosdev services template

The starting point for every "Services business" project — clinics, churches, schools, salons,
consultants. The builder copies this template into the project's E2B sandbox and the AI agent edits it.

- Front end: Vite + React + Tailwind (`src/`), small History-API router (`src/lib/router.tsx`)
- API: Hono on Cloudflare Workers (`worker/index.ts`), under `/api/*`
- Database: Cloudflare D1 (`migrations/`), one database per published project
- Photos: Cloudflare R2 (binding `PHOTOS`), served at `/api/photos/<key>`
- Business details: `shared/site.config.json` (validated by `shared/site-config.ts`): name, kind,
  tagline, address, WhatsApp, phone, email, opening hours, brand colours, hero photo, button label

## Run locally

```bash
npm install
npm run db:migrate:local
npm run dev                # http://localhost:5173
```

## Pages and API

| Page | What it shows |
|---|---|
| `/` | Hero, services (paginated, loading/empty/error states), opening hours and contact buttons |
| `/book` | Booking / enquiry form (`?service=<id>` preselects a service), thank-you with reference |
| `/privacy` | NDPA 2023 privacy notice |

| Route | What it does |
|---|---|
| `GET /api/services`, `GET /api/services/:slug` | Active services, paginated |
| `POST /api/enquiries` | Validated booking/enquiry (shared Zod schema), stored in D1 with a reference like `ENQ-7KQ2M9`; a filled honeypot field is accepted silently and not stored |
| `GET /api/photos/:key` | Owner-uploaded photo from R2, cached for a year |

Prices are integers in kobo; `NULL` means "ask for a price".

## Not yet

The owner can't yet see enquiries or edit services from the builder (the AI edits services through
migrations for now); no rate limiting on the enquiry form beyond the honeypot.
