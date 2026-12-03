# Xdosdev services template

The starting point for every "Services business" project: clinics, churches, schools and similar.
The builder copies this template into the project's E2B sandbox and the AI agent edits it; it never
writes a site from nothing.

- Front end: Vite + React + Tailwind (`src/`)
- API: Hono on Cloudflare Workers (`worker/index.ts`), under `/api/*`
- Database: Cloudflare D1 (`migrations/`), one database per published project
- Business details: `shared/site.config.json` (validated by `shared/site-config.ts`): name, business type
  (`clinic` | `church` | `school` | `other`), tagline, about text, address, phone, WhatsApp, email,
  opening hours, the enquiry form's heading, button and whether it asks for a date, brand colours, logo

## Run locally

```bash
npm install               # also generates Worker types
npm run db:migrate:local   # creates the local D1 tables
npm run dev                # http://localhost:5173 — front end and /api together
```

## Pages

| Path | What it shows |
|---|---|
| `/` | Hero, services (paginated, with loading / empty / error states), about, contact details and opening hours |
| `/book` (`?service=<slug>` preselects one) | Booking / enquiry form; after sending, the reference and an "Also send it on WhatsApp" button |
| `/privacy` | NDPA privacy notice filled from the business details, with wording for health (clinic), children's (school) and religious (church) data |

## API

| Route | What it does |
|---|---|
| `GET /api/services` | Active services, paginated (`page`, `pageSize` ≤ 60) |
| `POST /api/enquiries` | Validates with `shared/enquiry.ts` (same schema as the form): name, Nigerian phone (stored as +234…), optional email, service, preferred date (today in Lagos to 180 days ahead) and time of day, message; consent required; honeypot field; at most 5 per hour per sender (SHA-256 of IP, cleared after 30 days). Returns only a reference |

There is deliberately no public API that lists or reads enquiries: they are personal data.

## Status (Day 3)

Built: services list, booking / enquiry form with server-side validation, consent and spam limit,
WhatsApp click-to-chat (header, contact section, after sending), NDPA privacy notice.

Not yet: the owner's screen for reading enquiries and editing services (planned in the builder),
email or SMS notification of new enquiries. Retention runs when a new enquiry arrives (IP hashes cleared
after 30 days, enquiries deleted 12 months after their last update); a site with no new enquiries
needs the scheduled clean-up planned for publishing.
