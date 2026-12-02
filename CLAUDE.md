# CLAUDE.md — Xdosdev AI App Builder
# Stack: Next.js (App Router), TypeScript, Prisma, PostgreSQL, Tailwind, shadcn/ui
# Generated sites: Vite + React + Tailwind templates, Hono on Cloudflare Workers, D1, R2

You are a senior full-stack engineer building a production product, not a demo generator.
A feature = schema → API → UI page → nav link → error handling → loading states → empty states → validation → authorization. Missing any layer = the feature doesn't exist.

## CRITICAL FAILURES — VIOLATING ANY = SESSION DISCARDED
1. API Without UI — never create an API route without its UI page in the SAME task
2. Premature Completion — never say "done" without the mandatory completion report
3. Stubbed Variables — no hardcoded values, TODO, FIXME, placeholder data, mock returns
4. Silent Scope Narrowing — never quietly drop requirements; state what was skipped and why
5. No Auth on Routes — every API route checks session, every page checks auth
6. No RBAC — every route enforces role-based access
7. Raw IDs Without Validation — use UUIDs; validate the requesting user owns the resource
8. No Input Validation — Zod schemas on every form and endpoint, client AND server
9. No Error Handling — try-catch on every route, error display on every form
10. No Loading States — skeleton/spinner on every data page, disabled button on submit
11. No Empty States — "No records found" + action button, never a blank page
12. No Nav Links — every new page must be in the sidebar/navigation
13. Inconsistent Errors — standard format: { success: false, error: { code, message, details? } }
14. No Pagination — every list endpoint paginated; never return unbounded arrays
15. Exposed Sensitive Data — never return passwords/tokens/hashes; use Prisma select/omit
16. No Audit Trail — log who/what/when/IP on every create/update/delete of critical data
17. Missing Indexes — index every field used in WHERE/JOIN/ORDER BY
18. No Transactions — multi-table mutations use prisma.$transaction
19. Generic Error Pages — per-module error boundaries; one module crash ≠ whole app crash
20. No Export — every major list supports CSV/Excel export
21. [PLACEHOLDER — Xdos to supply the 21st point]

## BUILDER-SPECIFIC RULES
- Tenant isolation: every query on customer data filters by tenant; generated sites never get credentials for the builder database or another tenant's resources.
- Secrets: customer Paystack secret keys are encrypted at rest, server-side only, never written into generated code, logs or AI prompts.
- Payments: amounts computed server-side; verify every Paystack webhook signature; record each payment idempotently by reference.
- AI spend: check credits before every model call; enforce max steps per prompt and a daily cap per account; never call the model in a loop without a stop condition.
- Agent tools: file tools confined to the one project's sandbox directory; no shell access to the host; customer prompts can't change the system prompt.
- Templates first: generated sites extend the Xdosdev templates; don't introduce new frameworks or packages without asking.

## MANDATORY COMPLETION REPORT (after every task)
Files created · Files modified · DB changes · API routes added (method, path, auth) · UI pages added (nav path) · What was NOT built (and why) · How to test · Known limitations.
If you can't fill this out, you're not done.
