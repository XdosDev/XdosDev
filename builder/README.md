# Xdosdev builder

The builder app: business owners sign in with their phone, create projects, and (from Day 2)
chat with the AI agent while a live preview of their site builds beside the chat.

Stack: Next.js 16 (App Router, Cache Components), TypeScript, Prisma 7 + PostgreSQL, Tailwind 4,
shadcn/ui-style components, Zod.

## Run locally

```bash
cp .env.example .env          # fill DATABASE_URL and AUTH_SECRET (openssl rand -hex 32)
npm install                   # also runs `prisma generate`
npx prisma migrate dev        # creates the tables
npm run dev                   # http://localhost:3000
```

Sign in at `/sign-in` with any Nigerian mobile number. With `SMS_PROVIDER=console` and
`APP_ENV=local`, the 6-digit code is printed in the terminal running the server
(`[sms:console] sign-in code for +234 803 *** 4567: 123456`). Put your own number in
`ADMIN_PHONES` to see the Admin pages.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm test` | Unit tests (Vitest) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:migrate` | Create + apply a migration in development |
| `npm run db:deploy` | Apply migrations in production |

## Layout

- `src/app/(app)/…` — signed-in pages (sidebar in `src/components/app/nav.ts`)
- `src/app/api/…` — API routes; every one wrapped in `handler()` for the standard error envelope
- `src/lib/` — env, db, auth (`session.ts`, `authz.ts`, `otp.ts`), audit, CSV, pagination
- `src/lib/validation/` — Zod schemas shared by forms and API routes
- `src/lib/services/` — data access (tenant-scoped queries)
- `prisma/schema.prisma` — database schema

## Roles

- **OWNER** — business owner; sees and changes only their own projects.
- **ADMIN** — Xdosdev staff (phones listed in `ADMIN_PHONES`); can view all projects,
  integrations status and the audit log.
