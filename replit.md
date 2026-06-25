# Continuum

A privacy-preserving Bitcoin inheritance protocol that uses Lightning Network proof-of-life payments to monitor wallet activity and trigger automated asset recovery when a user becomes inactive.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/continuum run dev` — run the frontend (port 23222)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind CSS + shadcn/ui (dark theme)
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for API contract
- `lib/db/src/schema/` — Drizzle table definitions (vaults, beneficiaries, pings, recovery, activity)
- `artifacts/api-server/src/routes/vaults.ts` — all Continuum route handlers
- `artifacts/continuum/src/` — React frontend (pages, components, layout)

## Architecture decisions

- Contract-first API: OpenAPI spec → Orval codegen → typed React Query hooks + Zod server validators
- Bitcoin multisig descriptors are generated deterministically from owner + beneficiary pubkeys using `wsh(sortedmulti(...))` format; Bitcoin Core regtest is optional — descriptor preview works without it
- Lightning proof-of-life pings are simulated (fake invoice strings) for the demo; real Lightning integration would use LND or CLN
- Recovery packages are base64-encoded JSON payloads; in production these would be encrypted with beneficiary public keys (e.g. age encryption)
- Inactivity engine is not yet a background cron — `daysUntilTrigger` is computed on-the-fly from `last_ping_at`

## Product

- **Vaults** — create inheritance vaults with owner pubkey, inactivity threshold, and multisig policy (m-of-n)
- **Proof-of-life pings** — send Lightning payments to confirm wallet activity; resets the inactivity clock
- **Beneficiaries** — assign primary/backup recipients with Bitcoin pubkeys
- **Recovery engine** — manual trigger (demo) or automatic when threshold exceeded; releases encrypted packages to each beneficiary
- **Bitcoin multisig** — generates `wsh(sortedmulti(...))` descriptor and regtest address for each vault

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Always run `pnpm --filter @workspace/api-spec run codegen` after changing `openapi.yaml`
- Run `pnpm --filter @workspace/db run push` after changing schema files
- Restart API server workflow after any backend code changes (it builds on start)
- CSS `@import url()` for Google Fonts must be the first line in `index.css` (before `@import "tailwindcss"`)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
