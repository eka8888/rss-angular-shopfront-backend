# Project Context

This repository (`shopfront-api`) implements the custom Node.js backend that replaces CommerceTools for the existing Angular frontend (`rss-angular-shopfront-frontend`). The backend must satisfy `docs/API_CONTRACT.md` and `docs/DATABASE_SCHEMA.md`, which were derived from the frontend's actual current usage of CommerceTools — not from a generic e-commerce feature list.

The approved MVP scope includes only:

- Registration
- Login
- Logout behavior (stateless no-op placeholder per `docs/API_CONTRACT.md` §4)
- Current-user profile (`GET /users/me`)
- Profile update
- Password change
- Address CRUD
- Default shipping and billing addresses
- Product listing
- Product details
- Product search
- Category listing

Explicitly out of scope, and not to be added without an explicit user request:

- Backend cart
- Checkout
- Orders
- Payments
- Admin panel
- Inventory management
- Microservices
- AWS-specific infrastructure

The backend is implemented end-to-end for the approved MVP scope. All four feature modules exist under `src/modules/` (`auth`, `users` — profile, password change, address CRUD and defaults — `products`, `categories`), following the Route → Controller → Service → Repository → Prisma layering below. The Prisma schema and migrations (`prisma/schema.prisma`, `prisma/migrations/`) are in place against a PostgreSQL database. Zod validation, centralized error handling, JWT authentication, rate limiting on `/auth/register`/`/auth/login`, and Helmet security headers are all implemented. An OpenAPI 3.1 document is generated at runtime from the same Zod schemas used for request validation (`src/openapi/`, served at `/openapi.json` and `/api-docs`). An integration test suite (Vitest + Supertest, run against a real PostgreSQL instance) covers all endpoints, and a GitHub Actions CI workflow (`.github/workflows/ci.yml`) runs typecheck/lint/format/test on every push and pull request. `docs/API_CONTRACT.md` and `docs/DATABASE_SCHEMA.md` remain the authoritative design-intent references (see Source of Truth below) even though the implementation they describe now exists — treat them as the spec, and the source code as the current build against that spec.

---

# Required References

Before planning or implementing any backend feature, always read:

- docs/API_CONTRACT.md
- docs/DATABASE_SCHEMA.md

These documents define the approved MVP scope and are the primary planning references for this repository.

# Source of Truth

For intended system behavior:

1. docs/API_CONTRACT.md
2. docs/DATABASE_SCHEMA.md
3. Approved user instructions

For the current implementation state:

1. Actual backend source code
2. package.json
3. Prisma schema and migrations
4. Tests

If implementation and documentation differ, report the contradiction before making changes.
Never silently modify implementation or documentation to resolve conflicts.

---

# Technology Stack

- Node.js
- TypeScript
- Express
- PostgreSQL
- Prisma
- Zod (validation)
- JWT (authentication)
- bcrypt (password hashing)
- Vitest (unit/integration tests)
- Supertest (HTTP-level testing)
- ESLint
- Prettier
- @asteasolutions/zod-to-openapi (generates the OpenAPI document from the existing Zod schemas)
- swagger-ui-express (serves interactive API docs)

Do not add technologies beyond this list unless the MVP scope changes — e.g. no Redis, no message queues, no GraphQL, no ORMs other than Prisma.

---

# Architecture Rules

Use a modular monolith. Planned structure:

```
src/
  config/
  middleware/
  modules/
    auth/
    users/
    products/
    categories/
  shared/
  app.ts
  server.ts
```

Each module may contain: `routes`, `controller`, `service`, `repository`, `schema`, `types`.

Layering rules:

- Controllers handle HTTP only — parse the request, call a service, shape the response. No business logic in controllers.
- Services contain business logic.
- Repositories contain Prisma/database access only — no HTTP objects (`req`/`res`) inside repositories.
- Zod validates input at the API boundary (controller/middleware layer) — not deep inside services or repositories.
- Middleware handles cross-cutting HTTP concerns (auth, error handling, logging).
- No business logic in route files.
- No direct Prisma access from controllers — always go through a repository.

---

# API Rules

- Follow `docs/API_CONTRACT.md` exactly — endpoint paths, DTO field names/types, status codes, and the error response shape.
- Use `/api/v1` as the API path prefix (`docs/API_CONTRACT.md` §2).
- Use `camelCase` JSON field names throughout.
- Return the standard error shape (`docs/API_CONTRACT.md` §3) for every error response.
- Do not return CommerceTools-specific structures — no `masterVariant`, no `{ "en-US": ... }` localized wrappers, no `results` envelope, no `version`/optimistic-concurrency fields.
- Do not add undocumented endpoints.
- Any endpoint contract change must update `docs/API_CONTRACT.md` **first**, before implementation.
- `GET /health`, `GET /openapi.json`, and `GET /api-docs` are ops/tooling routes outside the `/api/v1` contract surface — they are not "undocumented endpoints" in the sense of the rule above. `GET /openapi.json`/`GET /api-docs` are a generated view of the real implementation (built from the same Zod schemas used for request validation), not a competing source of truth — `docs/API_CONTRACT.md` remains authoritative for design intent and rationale.

---

# Database Rules

- Follow `docs/DATABASE_SCHEMA.md` — table names, column names/types.
- Use only the four MVP tables: `users`, `addresses`, `categories`, `products`. Do not add speculative tables (`carts`, `orders`, `payments`, `refresh_tokens`, admin/role tables, etc. — see `docs/DATABASE_SCHEMA.md` §15).
- Use Prisma migrations for all schema changes — no manual/ad-hoc DDL against a shared environment.
- Use UUID primary keys.
- Never store plaintext passwords — `users.password_hash` only, via bcrypt.
- Normalize email before storing and looking it up (see `docs/DATABASE_SCHEMA.md` §16 — case-sensitivity is an open question; confirm the approach before implementing uniqueness/login checks).
- Preserve stable product `key` values — `products.key` is the identifier exposed to the frontend as `Product.id` and used in existing product URLs (`docs/DATABASE_SCHEMA.md` §7, §11).
- Any schema change must update `docs/DATABASE_SCHEMA.md` **first**, before writing a migration.
- Normalize email addresses before storing and lookup using:
  trim().toLowerCase()

- Always return normalized email values in API responses.

---

# Security Rules

- Use environment variables for all secrets and connection strings (`DATABASE_URL`, JWT signing secret, etc.).
- Never commit `.env`.
- Maintain `.env.example` with placeholder names only — no real values.
- Hash passwords with bcrypt before persistence; never log or return them.
- Verify the JWT on every protected route (everything under `/users/me*` and `POST /auth/logout`, per `docs/API_CONTRACT.md` §10).
- Check address ownership (`address.userId === req.user.id`, derived from the verified JWT) on every address read/write.
- Do not reveal whether another user's address exists — return a uniform `404` for both "does not exist" and "belongs to another user" (resolved in `docs/API_CONTRACT.md` §13; never `403` for this case).
- Validate every external input at the API boundary with Zod before it reaches a service or repository.
- Never log passwords, JWTs, database URLs, or other secrets.
- Logout must remain stateless for the MVP.
- Do not introduce session storage, Redis, refresh-token tables, or token blacklists unless explicitly approved.

---

# Error Handling

Use the standard API error shape for every 4xx/5xx response:

```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "Human-readable message",
    "details": []
  }
}
```

- Handle errors centrally via error-handling middleware — do not hand-roll error responses in individual controllers.
- Never expose stack traces or internal error details in production responses.

---

# AI-Native Workflow

For every task:

1. **Inspect** — read the relevant document(s)/file(s) before proposing anything; never assume content from memory.
2. **Explain findings** — state the current state in plain terms, with exact file paths.
3. **Propose a small plan** — the smallest change that accomplishes the approved goal.
4. **Wait for approval** — do not start editing before the plan is confirmed, for any non-trivial change.
5. **Implement** — modify only the approved files.
6. **Run validation** — actually run the applicable command(s); do not skip this step, and do not claim a command passed unless it was actually run this session.
7. **Summarize changes** — exact file paths and why they changed.
8. **Report limitations** — anything not covered, uncertain, or deferred.

---

# Change Rules

- Do not make unrelated changes — modify only the files explicitly approved for a given task.
- Do not perform large rewrites without approval — prefer the smallest diff that accomplishes the approved change.
- Do not delete planning documents (`docs/API_CONTRACT.md`, `docs/DATABASE_SCHEMA.md`).
- Do not change API or database contracts silently — update the relevant doc first.
- Do not claim a validation command passed unless it was actually run in this session.
- Do not execute destructive database or Git commands (drops, resets, force-pushes) without explicit approval.

---

# Validation Commands

From this repository's actual `package.json`, as of the remediation phase:

```
npm run dev              # tsx watch src/server.ts — local dev server with auto-reload
npm run build             # tsc -p tsconfig.json — compiles src/ to dist/
npm run start              # node dist/server.js — runs the compiled build
npm run typecheck           # tsc --noEmit && tsc -p tsconfig.test.json — checks src/ then src/+tests/ together
npm run lint                  # eslint .
npm run format                 # prettier --write .
npm run format:check            # prettier --check .
npm test                         # vitest run
npm run db:generate                # prisma generate — regenerates the Prisma Client from schema.prisma
npm run db:migrate                  # prisma migrate dev — applies pending migrations locally
npm run db:migrate:status            # prisma migrate status — checks migration state without applying
npm run db:seed                       # tsx prisma/seed.ts — upserts dev categories/products (refuses to run in production)
```

Claude must inspect `package.json` before running any of these and must not invent a script that isn't defined there.

Prisma is pinned to the 6.x major line (`^6.19.3`) — Prisma 7 removed `datasource.url = env("DATABASE_URL")` and the `prisma-client-js` generator in favor of a `prisma.config.ts` + driver-adapter pattern, which `docs/DATABASE_SCHEMA.md` §10 does not describe. Do not upgrade to Prisma 7 without updating that doc first.

---

# Definition of Done

A task is complete only when:

- The approved behavior is implemented per `docs/API_CONTRACT.md` / `docs/DATABASE_SCHEMA.md`.
- TypeScript compilation passes.
- Lint passes.
- Relevant tests or manual validation actually pass — and were actually run, not merely described.
- No unrelated files were changed.
- `docs/API_CONTRACT.md` / `docs/DATABASE_SCHEMA.md` were updated first, if the contract or schema changed.
- Limitations, open questions, or deferred items are explicitly reported.

---

# Communication Style

Claude should:

- Be concise.
- Use exact file paths (e.g. `docs/API_CONTRACT.md:196-203`), not vague references.
- Distinguish facts (confirmed by reading the docs/code) from assumptions (inferred, or stated by the user without evidence).
- Explain important Node.js/backend concepts in clear, beginner-friendly language.
- Ask before changing scope — if a request implies touching cart, checkout, orders, payments, admin, or inventory, stop and confirm before proceeding.
