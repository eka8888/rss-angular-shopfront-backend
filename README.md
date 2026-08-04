# ShopFront API

A custom Node.js/TypeScript backend that replaces CommerceTools for the `rss-angular-shopfront-frontend` Angular app. It implements only the functionality the frontend actually uses today — registration, login, profile/address management, and a read-only product/category catalog — not a generic e-commerce backend.

## Project Overview

This API is a from-scratch replacement for a third-party CommerceTools integration. The scope is deliberately narrow and evidence-based: every endpoint in [`docs/API_CONTRACT.md`](docs/API_CONTRACT.md) was derived from an audit of what the existing Angular frontend actually calls, not from a generic feature checklist. Cart, checkout, orders, payments, and admin functionality are explicitly out of scope — those flows are either client-side-only (`localStorage`) or not implemented against CommerceTools today, so there is nothing for this backend to replace.

- **Base URL (local):** `http://localhost:3000/api/v1`
- **Interactive docs:** `http://localhost:3000/api-docs`
- **Health check:** `http://localhost:3000/health`

## Tech Stack

| Concern            | Choice                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime / language | Node.js, TypeScript (strict mode)                                                                                                              |
| HTTP framework     | Express 5                                                                                                                                      |
| Database           | PostgreSQL                                                                                                                                     |
| ORM                | Prisma                                                                                                                                         |
| Validation         | Zod                                                                                                                                            |
| Auth               | JWT (`jsonwebtoken`), bcrypt                                                                                                                   |
| API docs           | `@asteasolutions/zod-to-openapi` + `swagger-ui-express` (generated from the same Zod schemas used for request validation, not hand-maintained) |
| Testing            | Vitest + Supertest, run against a real Postgres instance (no mocking)                                                                          |
| Hardening          | `helmet` (security headers), `express-rate-limit` (auth brute-force protection)                                                                |
| Lint / format      | ESLint (typescript-eslint) + Prettier                                                                                                          |

No ORM other than Prisma, no message queues, no GraphQL, no Redis, no session store — the stack is intentionally minimal for the project's size.

## Architecture Overview

A modular monolith with a strict layering rule enforced across every module:

```
Route → Controller → Service → Repository → Prisma
```

- **Routes** wire URLs to controllers and attach middleware (auth, validation). No business logic.
- **Controllers** handle HTTP only: parse the request, call a service, shape the response. No business logic, no direct Prisma access.
- **Services** contain all business logic: validation-adjacent rules, orchestration across repositories, translating Prisma errors into domain errors (`AppError`).
- **Repositories** are the only layer that touches Prisma. They never see `req`/`res`.
- **Zod schemas** validate every external input (body, query, and path params) at the API boundary, before it reaches a service.

This structure is applied uniformly to all four feature modules (`auth`, `users`, `products`, `categories`) — there is no per-module deviation, no dependency-injection container, and no additional architectural layer (no CQRS, no event bus, no hexagonal/ports-and-adapters ceremony). For four entities and fourteen endpoints, that extra structure would be overhead without a corresponding benefit.

## Folder Structure

```
src/
  config/           # env validation (Zod), Prisma client singleton
  middleware/        # auth, validation (body/query/params), rate limiting, error handling
  modules/
    auth/             # register, login, logout
    users/              # profile, password change, address CRUD + defaults
    products/            # list/search/filter/paginate, detail-by-key
    categories/            # list
  shared/
    dto/                    # response DTOs + Prisma-model-to-DTO mappers
    errors/                  # AppError (the one error type services throw)
    validation/                # Zod validators shared across modules (email, password, postal code)
    jwt.ts, password.ts, auth-context.ts
  openapi/            # Zod-schema → OpenAPI 3.1 document generation, Swagger UI mount
  app.ts               # Express app factory: middleware + route wiring
  server.ts             # HTTP listener + graceful shutdown

prisma/
  schema.prisma       # 4 models: User, Address, Category, Product
  migrations/          # applied migration history

tests/                  # Vitest + Supertest integration tests, mirrors src/ structure
docs/
  API_CONTRACT.md               # authoritative API design spec
  DATABASE_SCHEMA.md              # authoritative DB design spec
  FRONTEND_INTEGRATION_GUIDE.md     # implementation-derived summary for the Angular team
```

Each module contains only the files it needs (`routes`, `controller`, `service`, `repository`, `schema`, `types`) — `categories` has no `schema.ts` because it takes no input at all.

## Installation

```bash
npm install
```

## Environment Variables

Copy `.env.example` to `.env` and fill in real values:

| Variable         | Required | Default                 | Notes                                                   |
| ---------------- | -------- | ----------------------- | ------------------------------------------------------- |
| `NODE_ENV`       | no       | `development`           | `development` \| `production` \| `test`                 |
| `PORT`           | no       | `3000`                  |                                                         |
| `CORS_ORIGIN`    | no       | `http://localhost:4200` | Must match the Angular dev server's origin exactly      |
| `DATABASE_URL`   | **yes**  | —                       | e.g. `postgresql://user:password@localhost:5432/dbname` |
| `JWT_SECRET`     | **yes**  | —                       | Min 16 characters; the app refuses to start without one |
| `JWT_EXPIRES_IN` | no       | `1h`                    | Passed directly to `jsonwebtoken`'s `expiresIn` option  |

Env vars are validated with Zod at boot (`src/config/env.ts`) — a missing `DATABASE_URL` or a too-short `JWT_SECRET` fails fast with a readable error instead of surfacing as a confusing runtime failure later.

## Database Setup & Migrations

A reachable PostgreSQL instance is required — there is no bundled/managed Postgres startup in this repo.

```bash
npm run db:generate        # regenerate the Prisma Client from schema.prisma
npm run db:migrate         # apply pending migrations (prisma migrate dev)
npm run db:migrate:status  # check migration state without applying anything
```

There is no seed script. To exercise the product/category endpoints locally, either insert rows via `npx prisma studio`, or via direct SQL — the auth/profile/address flows work with zero seed data since they create their own rows.

## Running the Application

```bash
npm run dev     # tsx watch — auto-reloads on file changes
```

or a compiled run:

```bash
npm run build
npm start
```

Verify it's up:

```bash
curl http://localhost:3000/health
# {"status":"ok"}
```

## Running Tests

```bash
npm test
```

Tests are integration tests that run against a real PostgreSQL database (pointed to by `DATABASE_URL`) via Supertest — nothing is mocked. Each test file creates its own uniquely-emailed users/products and cleans them up in `afterEach`, so the suite is safe to run repeatedly without manual DB resets.

## Git Hooks

This repo uses [Husky](https://typicode.github.io/husky/) + [lint-staged](https://github.com/lint-staged/lint-staged) to catch problems before they reach CI or a reviewer. Hooks are installed automatically via the `prepare` script the first time you run `npm install`.

**Pre-commit** (`.husky/pre-commit`) — fast, runs on every commit:

1. `npx lint-staged` — runs ESLint (`--fix`) and Prettier (`--write`) on staged `*.{ts,js,mjs}` files, and Prettier on staged `*.{json,md,yml,yaml,prisma}` files. Only files you've actually staged are touched; fixes are re-staged automatically.
2. `npm run typecheck` — full-project type check.

**Pre-push** (`.husky/pre-push`) — slower, runs once before pushing:

1. `npm run lint`
2. `npm run format:check`
3. `npm test` — the full integration suite.

**Why tests run only on pre-push, not pre-commit:** the suite hits a real PostgreSQL database (see [Running Tests](#running-tests) above), not mocks. Running it on every commit would make routine, small commits slow and would fail outright on a machine without Postgres reachable — the sort of friction that trains people to reach for `--no-verify` out of habit rather than genuine need. Pre-push is the one gate that must not be skipped before code leaves your machine, so the slow, high-value check belongs there; pre-commit stays fast enough to run without thinking about it.

**Before pushing:** make sure PostgreSQL is running and reachable at the `DATABASE_URL` in your `.env` (see [Environment Variables](#environment-variables) and [Database Setup & Migrations](#database-setup--migrations) above) — `npm test` in the pre-push hook will fail if it isn't.

**What's excluded from lint-staged:** `node_modules/`, `dist/`, `coverage/`, and any `.env*` file. These aren't special-cased in `.lintstagedrc.json` — lint-staged only ever runs against files that are actually staged, and `node_modules/dist/coverage` are `.gitignore`d (git won't let them be staged at all), while `.env*` files simply don't match either configured glob pattern (no `.ts`/`.js`/`.mjs`/`.json`/`.md`/`.yml`/`.yaml`/`.prisma` extension). There's no separate generated-Prisma-client directory in this project (the default `prisma-client-js` output lives under `node_modules`), so it's covered by the same `node_modules` exclusion.

**Bypassing a hook:** `git commit --no-verify` / `git push --no-verify` skip the hooks entirely. Only do this when you have a genuine, understood reason (e.g. committing a work-in-progress branch nobody else will pull, or the local Postgres instance is down and you've already verified the change manually) — routine use defeats the entire point of having the hooks, and an unverified push is exactly the kind of thing they exist to catch before it reaches `origin`.

## OpenAPI / Swagger Documentation

- **Swagger UI:** `http://localhost:3000/api-docs`
- **Raw OpenAPI 3.1 JSON:** `http://localhost:3000/openapi.json`

The OpenAPI document is generated at runtime from the same Zod schemas used for request validation (`src/openapi/`) — it is not hand-written and cannot drift from the validation rules the way a manually maintained spec can. A dedicated test (`tests/openapi/openapi.test.ts`) additionally diffs a live API response against the generated schema to catch response-shape drift.

`docs/API_CONTRACT.md` remains the authoritative source for _design intent and rationale_ (why an endpoint is shaped the way it is); the generated OpenAPI document is the authoritative source for _current runtime behavior_.

## Available Scripts

| Script                      | Command                                     | Purpose                                                  |
| --------------------------- | ------------------------------------------- | -------------------------------------------------------- |
| `npm run dev`               | `tsx watch src/server.ts`                   | Local dev server with auto-reload                        |
| `npm run build`             | `tsc -p tsconfig.json`                      | Compile `src/` to `dist/`                                |
| `npm start`                 | `node dist/server.js`                       | Run the compiled build                                   |
| `npm run typecheck`         | `tsc --noEmit && tsc -p tsconfig.test.json` | Type-check `src/`, then `src/` + `tests/` together       |
| `npm run lint`              | `eslint .`                                  | Lint the whole project                                   |
| `npm run format`            | `prettier --write .`                        | Format the whole project                                 |
| `npm run format:check`      | `prettier --check .`                        | Check formatting without writing                         |
| `npm test`                  | `vitest run`                                | Run the full test suite once                             |
| `npm run db:generate`       | `prisma generate`                           | Regenerate the Prisma Client                             |
| `npm run db:migrate`        | `prisma migrate dev`                        | Apply pending migrations locally                         |
| `npm run db:migrate:status` | `prisma migrate status`                     | Check migration state                                    |
| `npm run prepare`           | `husky`                                     | Installs Git hooks (runs automatically on `npm install`) |

## Design Decisions

A few choices worth knowing the reasoning behind (all documented in more depth in `docs/API_CONTRACT.md` and `docs/DATABASE_SCHEMA.md`):

- **No CommerceTools `version` field / optimistic concurrency.** The frontend has no concurrent-edit requirement for a single user editing their own profile, so mutating endpoints simply apply the update rather than threading version numbers through every call.
- **Search, category filtering, and pagination all live on `GET /products`**, not on separate endpoints. The frontend already treats "browse" and "search" as the same data source feeding the same component — one resource, one DTO, one pagination contract is the smallest API surface that covers the actual usage.
- **`POST /auth/logout` is a stateless no-op.** The JWT design has no server-side session store, so there's nothing to invalidate. It exists as a forward-compatible seam (a definitive 401-vs-204 signal) rather than pretending to do real revocation it can't yet do.
- **Address ownership violations return `404`, never `403`.** Returning `404` for both "doesn't exist" and "belongs to someone else" avoids leaking which case occurred.
- **Products have both a UUID primary key and a separate, stable `key` slug.** The UUID is the internal PK; `key` is the human-readable identifier already baked into existing frontend routes and must survive re-import from CommerceTools with unchanged values.
- **Monetary values are decimal major units (`24.99`), not integer cents.** The frontend's internal model is already post-division dollars by the time it reaches any component, so the backend does that conversion once, at write time, instead of carrying CommerceTools' cent-amount convention forward.
- **`RATE_LIMITED` shares a single limiter across `/auth/register` and `/auth/login`.** A combined budget (10 requests / 15 minutes per client) is simpler than per-endpoint limits and still closes the credential-stuffing and registration-abuse gap; it's disabled under `NODE_ENV=test` since the integration suite legitimately registers/logs in far more than a real client would within one test run.
- **Helmet's `contentSecurityPolicy` is disabled.** Swagger UI (the only HTML-serving route in the app) bootstraps itself with inline scripts/styles that Helmet's default CSP would block. Every other Helmet protection stays on; every other route in this API returns JSON, which CSP doesn't meaningfully protect.

## Future Improvements

Deliberately deferred for this MVP, not overlooked:

- Structured/leveled logging (e.g. `pino`) with request-correlation IDs, replacing the current `console.error`-only approach.
- `/health` extended to verify database connectivity, not just process liveness.
- CI workflow (lint + typecheck + test on push/PR).
- Docker / `docker-compose.yml` for a zero-friction local Postgres.
- Extend the OpenAPI drift-guard test pattern beyond `UserResponse` to `AddressSummaryResponse`, `ProductResponse`, and `CategoryResponse`.
- A `prisma migrate deploy` script for production migrations (only the dev-oriented `db:migrate` exists today).
- Password reset flow (no "forgot password" UI exists in the current frontend either, so this is a genuinely deferred feature, not a gap in this backend alone).
