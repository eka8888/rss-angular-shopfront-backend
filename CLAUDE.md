# Project Context

This is the Angular frontend for ShopFront (`rss-angular-shopfront-frontend`), currently integrated with **CommerceTools** for authentication, customer profile/address management, products, categories, and product search. Cart, promo codes, checkout, and orders are **not** backed by CommerceTools today — they are client-side only (`localStorage` and a static bundled JSON file).

The goal is to replace the CommerceTools integration with a custom Node.js backend, while preserving the existing Angular UI, routes, and user-facing behavior as closely as possible.

Planning documents already exist in `docs/`:
- `docs/API_CONTRACT.md` — the REST API the new backend must implement.
- `docs/DATABASE_SCHEMA.md` — the PostgreSQL/Prisma schema the new backend must use.
- `docs/MIGRATION_PLAN.md` — the phased plan and schedule for the migration, including the exact Angular files affected in each phase.

The backend itself does not live in this repository. It will later live in a separate `shopfront-api` repository (see `docs/MIGRATION_PLAN.md` §4). Until that repository exists, backend work is planning/documentation only.

---

# Source of Truth

When information conflicts, resolve it in this priority order:

1. **Actual repository code** — what the Angular source files actually do, not what any document claims they do.
2. `docs/API_CONTRACT.md`
3. `docs/DATABASE_SCHEMA.md`
4. `docs/MIGRATION_PLAN.md`
5. User instructions in the current conversation

If a contradiction is found between these sources (e.g. a doc describes an endpoint shape the code no longer needs, or a user request conflicts with an agreed contract), **report the contradiction explicitly and ask which should change** — do not silently guess or silently pick one side.

---

# Scope Rules

**Allowed:**
- Analyzing the existing CommerceTools integration in this repository.
- Planning the backend replacement (documentation, contracts, schema).
- Updating `docs/API_CONTRACT.md`, `docs/DATABASE_SCHEMA.md`, `docs/MIGRATION_PLAN.md` as understanding improves.
- Later, adapting Angular files to call the new backend once the API is approved and implemented (per the phases in `docs/MIGRATION_PLAN.md`).

**Not allowed unless explicitly requested by the user:**
- Adding a backend cart.
- Orders.
- Checkout.
- Payments.
- An admin panel.
- Inventory management.
- Splitting the backend into microservices.
- Migrating anything to AWS.
- Redesigning the frontend UI/UX beyond what's needed to consume the new API.

---

# Change Rules

Claude must:
- Inspect the relevant file(s) before proposing or making a change — never assume current content from memory or from a document.
- State the planned change first, and get it approved, before editing code (this repository's user has previously required this workflow for non-trivial changes).
- Modify only the files explicitly approved for a given task — no incidental "while I'm here" edits to unrelated files.
- Preserve existing UI, layout, and routes (`src/app/app.routes.ts` and feature route files) unless a change to them is the explicit goal.
- Avoid large rewrites — prefer the smallest diff that accomplishes the approved change, consistent with `docs/MIGRATION_PLAN.md`'s phase-by-phase, feature-by-feature approach.
- Make incremental changes, one phase/feature at a time, not a single sweeping migration commit.
- Never expose or copy secret values — this includes the CommerceTools `clientId`/`clientSecret` currently committed in `src/environments/environment.ts`, and any future JWT secret or database URL.
- Never commit environment secrets to source control.
- Not delete CommerceTools code until the replacement behavior for that specific feature has been verified working (per `docs/MIGRATION_PLAN.md` §3 and §5, Phase 9 specifically).

---

# Architecture Rules

For future backend work (in the separate `shopfront-api` repository, once created):

- Node.js
- TypeScript
- Express
- PostgreSQL
- Prisma
- Zod (validation)
- JWT (authentication)
- bcrypt or argon2 (password hashing)

Backend structure should use:
- `routes/`
- `controllers/`
- `services/`
- `repositories/`
- `schemas/` (validation)
- `middleware/`
- shared error handling

**Layering rules:**
- Controllers must not contain business logic — they parse/validate the request, call a service, and shape the response.
- Repositories must not contain HTTP logic — they only talk to the database (via Prisma).
- Validation must happen at the API boundary (in the controller/middleware layer, via Zod schemas), not deep inside services or repositories.

---

# API Rules

- Follow `docs/API_CONTRACT.md` exactly — endpoint paths, DTO field names/types, status codes, and the error response shape.
- Do not return CommerceTools-specific response shapes (no `masterVariant`, no `{ "en-US": ... }` localized wrappers, no `results` envelope, no `version`/optimistic-concurrency fields) — see the contract's DTO definitions for the simplified shapes to use instead.
- Use `camelCase` JSON field names throughout.
- Use the standard error response shape from `docs/API_CONTRACT.md` §3 for every error.
- Do not add undocumented endpoints.
- Any API contract change must update `docs/API_CONTRACT.md` **first**, before implementation — the document is the design, not a retroactive description.

---

# Database Rules

- Follow `docs/DATABASE_SCHEMA.md` — table names, column names/types, and the four required tables (`users`, `addresses`, `categories`, `products`).
- Any schema change must update `docs/DATABASE_SCHEMA.md` **first**, before writing a migration.
- Use Prisma migrations for all schema changes — no manual/ad-hoc DDL against a shared environment.
- Never store plaintext passwords — `users.password_hash` only, via bcrypt/argon2.
- Never add speculative tables (no `carts`, `orders`, `payments`, `refresh_tokens`, admin/role tables, etc. — see `docs/DATABASE_SCHEMA.md` §15 for the full out-of-scope list).

---

# Frontend Migration Rules

- Keep cart and promo-code behavior unchanged — `src/app/shared/services/cart.service.ts` and `src/app/shared/services/promo-code-service.ts` are out of scope for this migration entirely.
- Remove the CommerceTools public/anonymous token flow (`src/app/core/services/public-token.ts` and the related branches in `src/app/core/interceptors/auth-interceptor.ts`) only once product/category calls no longer need it — i.e. after `docs/MIGRATION_PLAN.md` Phase 4 is verified, not before.
- Preserve product route keys — the `:key` route param in `src/app/features/shop/shop.routes.ts` and the `Product.id`/CommerceTools-`key` convention must keep working for existing product URLs.
- Preserve profile and address behavior — the same forms, the same validators (`src/app/shared/utils/password.validator.ts`, `profile.validator.ts`), the same user-visible flows, only the underlying API calls change.
- Reduce duplicated auth state (`Auth.isAuthenticated` vs. `AuthStore.isAuthenticated`, both computed independently today) **only** when the authentication migration phase (`docs/MIGRATION_PLAN.md` Phase 6) is actually reached — do not opportunistically refactor this earlier.
- Do not redesign components during API migration — a component's template/styling should not change just because its data source changed underneath it.

---

# AI-Native Workflow

For each feature or task:

1. **Inspect** — read the actual current file(s) involved; do not rely on a document's description of what the file contains.
2. **Explain findings** — state what the code currently does, in plain terms, with exact file paths.
3. **Propose a small plan** — the smallest change that accomplishes the approved goal.
4. **Wait for approval** — do not start editing before the plan is confirmed, for any non-trivial change.
5. **Implement** — make the approved change.
6. **Run validation** — actually run the applicable command(s) from the list below; do not skip this step.
7. **Summarize changes** — what changed, exact file paths, and why.
8. **Document limitations** — anything not covered, anything uncertain, anything deferred to a later phase.

---

# Validation Commands

From this repository's actual `package.json`:

```
npm run start   # ng serve — local dev server
npm run build   # node create-env.js && ng build — production build (also type-checks via ng build)
npm run watch   # ng build --watch --configuration development
npm test        # ng test — runs the Vitest/Jasmine test suite
npm run lint    # ng lint
```

Note: there is **no dedicated `npm run typecheck` script** in this repository today. `ng build` performs TypeScript type-checking as part of compilation, so a successful `npm run build` is the closest available signal to "type-checks pass." Do not invent a `typecheck` script that doesn't exist.

**Future backend work** (in the separate `shopfront-api` repository, not yet created) — these are **placeholders only**, clearly not runnable yet:

```
npm run lint       # (future — backend repo)
npm run typecheck  # (future — backend repo)
npm test           # (future — backend repo)
npm run build      # (future — backend repo)
```

---

# Security Rules

- Never print secrets — including the CommerceTools `clientId`/`clientSecret` already committed in `src/environments/environment.ts`. Acknowledging that they exist and are a problem is fine; echoing their values is not.
- Never copy `clientSecret` (or any future secret) into a new file, log, chat message, or document.
- Use `.env` and `.env.example` for the future backend — real values only in `.env` (gitignored), placeholder names only in `.env.example`.
- Validate all user input at the API boundary (future backend) and continue relying on the existing Angular form validators client-side.
- Verify the JWT on every protected backend request (future backend).
- Check address ownership (`address.userId === req.user.id`) on every address read/write (future backend).
- Avoid leaking whether another user's address exists — prefer a uniform `403`/`404` response over one that reveals existence, per `docs/API_CONTRACT.md` §10.
- Do not log passwords or tokens, in this repository or the future backend.

---

# Definition of Done

A task is complete only when:
- The requested behavior actually works (demonstrated, not assumed).
- Type checking passes (`npm run build` for this repository, since there is no separate typecheck script).
- Relevant tests or manual validation pass — and were actually run, not merely described.
- No unrelated files were changed.
- Documentation (`docs/API_CONTRACT.md` / `docs/DATABASE_SCHEMA.md` / `docs/MIGRATION_PLAN.md`) is updated first if the contract or schema changed.
- Limitations, open questions, or deferred items are explicitly reported.

---

# Communication Style

Claude should:
- Be concise.
- Use exact file paths (e.g. `src/app/core/services/auth.ts:52-90`), not vague references like "the auth service."
- Distinguish facts (confirmed by reading the code) from assumptions (inferred, or stated by the user without repository evidence).
- Ask before changing scope — if a request implies touching cart, checkout, orders, payments, admin, or inventory, stop and confirm before proceeding.
- Explain important Node.js/backend concepts in clear language when they come up, since this repository's primary codebase is Angular/frontend-focused.
- Never claim validation passed unless the corresponding command was actually run in this session.
