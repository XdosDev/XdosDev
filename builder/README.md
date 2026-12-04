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
| `npm test` | Unit tests (Vitest). Set `TEST_DATABASE_URL` to a throwaway database to also run the agent-loop tests |
| `npm run e2b:build-template` | Builds the E2B sandbox templates from `../templates/shop` and `../templates/services` (`-- shop` or `-- services` for one; needs `E2B_API_KEY`; uses E2B build minutes) |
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

## AI builder (Day 2)

- An owner's message (`POST /api/projects/:id/runs`) charges credits and creates an `AgentRun`;
  the agent loop (`src/lib/agent/run-agent.ts`) then runs after the response with `after()`.
- The loop calls Claude (`ANTHROPIC_MODEL`, default `claude-sonnet-5-5`) with server-side
  fallback enabled, and file/build tools (`src/lib/agent/tools.ts`) that act only inside the
  project's E2B sandbox (`src/lib/sandbox/`). Paths are confined to the project's editable folders.
- Before every model call it checks: cancel, max steps, per-prompt cost, the account's daily cap
  and credits. Limits, prices and credit sizes live in `src/config/ai.ts`.
- Every file the agent changes is saved in `ProjectFile`, so a new sandbox can be rebuilt from
  the template plus those files. The conversation is stored append-only in `AgentMessage`.
- The workspace page polls `GET /api/projects/:id/chat` every 1.5 s while the AI works.

Agent-loop tests against a local database:

```bash
createdb xdos_builder_test   # or CREATE DATABASE as the postgres user
DATABASE_URL=postgresql://…/xdos_builder_test npx prisma migrate deploy
TEST_DATABASE_URL=postgresql://…/xdos_builder_test npm test
```

## Payments (Day 3)

- Shop owners connect their own Paystack account on the project's **Payments** tab
  (`GET/PUT/DELETE /api/projects/:id/payments`). The key is checked with a read-only Paystack call,
  then the secret key is encrypted with AES-256-GCM (`SECRETS_ENCRYPTION_KEY`, bound to the project id)
  and stored in `ProjectPaymentSettings`. No API returns it; audit entries record only mode + last 4.
- Only the project's owner can set or remove keys; admins can see whether they're connected.
- Test keys only for now (`ALLOW_LIVE_PAYSTACK_KEYS` in `src/lib/validation/payments.ts`).
- The shop template's cart, checkout, webhook and order page are described in `../templates/shop/README.md`.
  Generated sites read the key from the Worker secret `PAYSTACK_SECRET_KEY`, which the publish step
  (not built yet) will set; the preview sandbox never receives it.
- After changing `../templates/shop`, rebuild the E2B template (`npm run e2b:build-template`) so new
  previews start from it.

## Templates and photos (Day 3)

- Both templates work: **Online shop** (`../templates/shop`) and **Services business**
  (`../templates/services`: services list, opening hours, booking/enquiry form, privacy notice).
  Sandboxes start from `E2B_TEMPLATE_SHOP` / `E2B_TEMPLATE_SERVICES`.
- **Photos tab** (`/projects/:id/photos`): owners upload JPEG/PNG/WebP photos (2 MB, 60 per project,
  type checked from the file's bytes) with a description. Stored in `ProjectPhoto` (Postgres).
  `GET/POST /api/projects/:id/photos`, `PATCH/DELETE …/photos/:photoId`, `GET …/photos/:photoId/file`,
  `GET …/photos/export` (CSV). Uploads and deletions are audited.
- Photos are copied into the running preview's local R2 (`wrangler r2 bulk put --local`) and restored
  into every new sandbox; generated sites serve them at `/api/photos/<key>`. The agent finds them with
  its `list_photos` tool. Publish (not built yet) will copy them to the site's own R2 bucket.

## Roles

- **OWNER** — business owner; sees and changes only their own projects.
- **ADMIN** — Xdosdev staff (phones listed in `ADMIN_PHONES`); can view all projects,
  integrations status and the audit log.
