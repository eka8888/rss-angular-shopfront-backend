# Review Checklist Reference

Every check below is grounded in this project's actual, established conventions — not generic advice. Where a check says "flag if," it means flag a _deviation_ from the pattern; matching the pattern is not itself praiseworthy (it's the baseline), only deviations and genuinely novel good decisions are worth naming.

**Standing exception — do not flag:** Georgian-language comments in `src/app.ts`, `src/server.ts`, `src/config/env.ts`, `src/config/db.ts`, `src/modules/auth/auth.repository.ts`, `prisma/schema.prisma`, `eslint.config.mjs`, `vitest.config.ts`, and `tests/app.test.ts`. These are pre-existing and have been explicitly preserved by direct owner instruction multiple times. Do not suggest removing, translating, or "cleaning up" them. Only flag _new_ Georgian (or any language) comments explaining trivial mechanics in files that didn't previously have them, since that would be a new instance of the exact pattern the owner has chosen not to extend further, not a continuation of an accepted exception.

---

## Architecture

The established layering is **Route → Controller → Service → Repository → Prisma**, applied uniformly across `src/modules/{auth,users,products,categories}/`.

- **Controllers** (`*.controller.ts`) must only: parse `req`, call exactly one service function, shape the `res`. Flag any business logic, validation logic, or `@prisma/client`/`prisma` import in a controller file.
- **Services** (`*.service.ts`) own business logic and are the layer that catches Prisma errors and translates them to `AppError` (see `src/modules/auth/auth.service.ts`'s `P2002` catch and `src/modules/users/users.address.service.ts`'s `rejectIfAddressMissing` helper for `P2025` as the established pattern). Flag a repository function that swallows or translates Prisma errors itself — that responsibility belongs in the service layer in this codebase, and mixing the two inconsistently across modules is a real maintainability problem, not just style.
- **Repositories** (`*.repository.ts`) are the _only_ files that import `prisma` from `../../config/db.js` and call `prisma.*`. Flag any Prisma call outside a repository file.
- **Routes** (`*.routes.ts`) wire middleware (`authenticate`, `validateBody`/`validateQuery`/`validateParams`, `rate-limit`) to controllers. Flag any conditional/business logic in a routes file.
- **Zod schemas** (`*.schema.ts`) validate at the boundary only. Flag validation logic duplicated inside a service that a schema should already guarantee.
- Flag introduction of: a DI container, CQRS, an event bus, a repository-of-repositories, a generic `BaseRepository`/`BaseService` abstraction, or any other layer not already present — this project has explicitly and repeatedly rejected this category of complexity for its size (4 modules, ~14 endpoints). A new abstraction needs a concrete, current pain point it solves, not "this might help it scale."
- SOLID/DRY/KISS: judge against this codebase's own idioms (e.g. `src/shared/dto/user.mapper.ts`'s `toXResponse` functions, `src/shared/validation/common.schema.ts`'s shared validators) — flag _new_ duplication of something a shared helper already exists for, more than abstract principle violations in the abstract.

## API Design

Source of truth order: `docs/API_CONTRACT.md` → `docs/DATABASE_SCHEMA.md` → actual code (per `CLAUDE.md`). Flag any implementation that contradicts `docs/API_CONTRACT.md` as a **contract drift**, and say explicitly whether the doc or the code looks wrong — do not silently pick one.

- All routes live under `/api/v1`, `camelCase` field names, standard error shape `{ error: { code, message, details } }` — flag any deviation.
- Every external input (body, query, **and path params**) must be Zod-validated at the boundary via `validateBody`/`validateQuery`/`validateParams` before reaching a controller. This project shipped a real bug (fixed) where `:addressId` path params went unvalidated while the OpenAPI spec claimed they were — treat any new `:param` route without a matching `validateParams` call as the same class of bug, not a nitpick.
- New/changed endpoints must be registered in `src/openapi/paths.ts`, and any path-param or reusable schema must be **imported from its module's `.schema.ts` file**, not redefined inline in `paths.ts` — redefinition is exactly how the addressId drift happened. Flag any schema duplicated between a module's schema file and `openapi/paths.ts` or `openapi/schemas.ts`.
- Status codes: `200`/`201`/`204` on success per `docs/API_CONTRACT.md` §3, `400` validation, `401` auth, `404` not-found (including ownership violations — this project deliberately returns `404`, never `403`, for "not yours" to avoid leaking existence; flag a new `403` used for that purpose as inconsistent with the established, intentional design), `409` conflict, `429` rate-limited, `500` unhandled.
- Error codes are a fixed, meaningful vocabulary (`VALIDATION_ERROR`, `INVALID_CREDENTIALS`, `INVALID_CURRENT_PASSWORD`, `UNAUTHORIZED`, `EMAIL_ALREADY_EXISTS`, `NOT_FOUND`, `RATE_LIMITED`, `INTERNAL_SERVER_ERROR`) — flag a new ad hoc code that overlaps semantically with an existing one instead of reusing it.
- Idempotency: `PATCH /users/me` and address mutations are full-replace, not partial-patch despite the verb (documented, deliberate) — flag new endpoints that silently mix partial- and full-update semantics without the same explicit documentation.

## Database

- Repositories only — see Architecture above.
- Flag any `prisma.$queryRaw`/`$executeRaw` built with string interpolation of user input (SQL injection) — parameterized/tagged-template raw queries are fine, string concatenation is not, no exceptions.
- **N+1 detection**: flag a loop (`for`/`map`/`forEach`) that issues a Prisma call per iteration where a single `findMany`/`include`/`select` could fetch the same data in one round trip. Check new list-returning code the way `products.repository.ts`'s `findMany` + `count` via `Promise.all` already does it correctly (parallel, not sequential).
- **Transactions**: any operation that must succeed-or-fail as a unit (e.g. creating a user + its addresses, like `auth.repository.ts`'s `createUserWithAddresses`, or the unset-then-set pattern in `users.address.repository.ts`'s `setDefaultShipping`/`setDefaultBilling`) must use `prisma.$transaction`. Flag a new multi-step mutation lacking one where partial application would leave inconsistent data.
- **Race conditions**: a check-then-act pair (e.g. ownership check, then a separate mutation) without a transaction can lose a race to a concurrent request. This project's accepted mitigation is catching Prisma's `P2025` (record not found on update/delete) and translating it to the same `404` the initial check would have produced — flag a new check-then-act mutation that doesn't handle this failure mode at all (would surface as an unhandled 500).
- **Indexes**: cross-check any new `where` filter against `prisma/schema.prisma`'s `@@index`/`@unique` — flag a query filtering on an unindexed column that isn't the primary key, especially if it's on a table expected to grow (not `categories`, which is small and unpaginated by design).
- Migrations: flag hand-edited SQL in an already-applied migration file (must be a new migration instead), and flag any schema change in `schema.prisma` without a corresponding migration and without `docs/DATABASE_SCHEMA.md` updated first (per `CLAUDE.md`'s explicit rule).
- Monetary values are `Decimal`/major units (dollars), never integer cents — flag any new numeric money field that breaks this convention.

## Security

- **AuthN**: every route under `/users/me*` and `POST /auth/logout` must have `authenticate` in its middleware chain; everything else is intentionally public. Flag a protected-looking route missing `authenticate`, or a public route that gained it without a documented reason.
- **AuthZ**: every address read/write must verify `address.userId === req.user.id` server-side (never trust a body/path `userId`). Flag any new user-owned resource that skips an equivalent ownership check.
- **JWT**: payload is `{ sub: userId }` only — flag adding PII or roles to the JWT payload without a specific reason (bigger tokens, more to invalidate, more to leak). Flag any code that trusts a JWT claim beyond `sub` without re-verifying against the database.
- **Password handling**: bcrypt only, cost 12 (`src/shared/password.ts`), never logged, never included in a response (`toUserResponse` deliberately omits it — flag any new response shape that could leak `passwordHash`).
- **Input validation**: see API Design — every external input Zod-validated. Flag string inputs used directly in file paths, shell commands, or raw SQL (none currently exist — flag if introduced).
- **Rate limiting**: `src/middleware/rate-limit.ts` protects `/auth/register` + `/auth/login` only (shared 10-req/15-min budget), disabled under `NODE_ENV=test`. Flag a new unauthenticated, state-changing, or credential-adjacent endpoint (e.g. a future password-reset request endpoint) that ships without considering rate limiting.
- **Helmet**: `contentSecurityPolicy: false` in `src/app.ts` is a deliberate, documented choice (Swagger UI's inline scripts) — do not flag this as a misconfiguration; do flag if any _other_ Helmet default gets disabled without an equally explicit justification in a comment.
- **Secrets**: `JWT_SECRET` min-16-char-enforced at boot (`src/config/env.ts`), never logged. Flag any new secret/credential read directly from `process.env` bypassing the Zod-validated `env` object, and flag anything that would log a header, full request body, or error object without redaction on an auth-adjacent path.
- **OWASP Top 10 quick pass**: injection (see raw SQL above), broken auth (see AuthN/JWT above), sensitive data exposure (see password/secrets above), broken access control (see AuthZ above), security misconfiguration (Helmet/CORS — `CORS_ORIGIN` is a single configured origin, flag a wildcard `*` origin), vulnerable dependencies (flag a new dependency with a known-bad reputation or one duplicating something already in `package.json`), insufficient logging (flag an auth-relevant failure path that produces no log line at all, not asking for verbose logging everywhere).

## Performance

- Flag genuinely blocking/synchronous work on the request path (`fs.*Sync`, a large synchronous JSON parse/stringify of an unbounded payload, a CPU-heavy loop) — Node is single-threaded, this stalls every concurrent request, not just the one that triggered it.
- Flag `await` used sequentially where the operations are independent and could run via `Promise.all` (matching how `products.repository.ts` already parallelizes `findMany` + `count`).
- Flag unbounded result sets — any new list endpoint without the existing `limit`/`offset` pagination pattern (`products.schema.ts`), or a `limit` with no upper bound enforced.
- Flag obviously unnecessary re-fetching (e.g. re-querying data already in hand) — but do **not** flag the address-mutation pattern's extra `summarize()` read after a write; that's a deliberate, already-justified trade-off (API contract requires returning the full refreshed list), not an oversight.
- Memory: flag anything that accumulates unbounded state across requests at module scope (a growing array/Map never cleared) — the `PrismaClient` singleton in `src/config/db.ts` is correct and expected, not a leak.

## Code Quality

- Naming should match this codebase's conventions: `toXResponse`/`toXSummaryResponse` mappers, `assertOwnedX`/`getXOrThrow` guard functions, `*RequestBody`/`*Response` DTO type names. Flag a new name that doesn't fit an existing, established pattern for no reason.
- Flag functions doing more than one clearly-nameable thing, but calibrate to this codebase's actual function sizes (most are 5-20 lines) — a 40-line function here is already an outlier worth a Medium finding, not a 150-line one before it's worth mentioning.
- Flag dead code, unused exports, and commented-out code blocks (see Git section — these overlap).
- Flag magic numbers/strings that duplicate an existing named constant (e.g. a new hardcoded `12` where `SALT_ROUNDS` already exists, a new inline error code string that should reuse the existing vocabulary).
- Comments: flag comments that explain _what_ the code does when the code already reads clearly (this project's own style is comment-only-for-non-obvious-why, e.g. the logout no-op explanation in `auth.controller.ts`) — but see the standing Georgian-comment exception above before flagging any _existing_ comment.
- Overengineering: flag speculative flexibility (config options, abstraction layers, generic parameters) added for a use case that doesn't exist yet.

## Testing

Convention: Vitest + Supertest against a **real** PostgreSQL database, no mocking (see `tests/`). Each file creates its own randomly-emailed/keyed fixtures and cleans them up in `afterEach`.

- Flag new business logic (a new service function, a new validation branch, a new error path) with no corresponding test in `tests/`, mirroring the existing per-module file layout (`tests/<module>/<feature>.test.ts`).
- Flag a new endpoint missing the standard coverage pattern already established for every existing endpoint: happy path, the documented validation-error case, the documented auth-error case (401 if protected), and the documented not-found/conflict case where applicable.
- Flag a new `:id`/`:key`-style path param with no test for the malformed-input case — this is precisely the gap that let the `addressId` UUID-validation bug ship previously.
- Flag a new concurrent/race-prone mutation with no test proving the race resolves to a clean error rather than a 500 (see `tests/users/addresses.test.ts`'s concurrent-delete test as the established pattern).
- Do not ask for mocked unit tests as a substitute for the integration style already in use here — that would be inconsistent with this project's deliberate testing philosophy, not an improvement on it.

## Git

Applies to whatever `git status`/`git diff` show for the current scope (see SKILL.md's scope determination).

- **Unrelated changes**: flag any file in the diff that has no plausible connection to the stated purpose of the change (e.g. an unrelated formatting-only diff to a file nobody meant to touch, or a change bundling two unrelated features/fixes together).
- **Debug code**: flag any new `console.log`/`console.debug`/`console.info`/`console.warn` — note that `console.error(err)` in `src/middleware/error-handler.ts` is the one sanctioned, existing use (unexpected-error logging), not a violation; flag _new_ console statements elsewhere, and flag `debugger;` statements anywhere.
- **Commented-out code**: flag blocks of code left commented out rather than deleted (git history is the record, not a comment).
- **Temporary/scratch files**: flag any file that looks like throwaway debugging output (`*.tmp`, `*-scratch.*`, `*-debug.*`, stray files at the repo root that don't belong to the established `src`/`tests`/`prisma`/`docs`/`.github` structure).
- **Secrets**: flag any `.env` file, real credential, API key, or connection string with a real host/password in the diff — `.env.example`'s placeholder values are fine and expected.
- **Generated/ignored content**: flag `dist/`, `coverage/`, `node_modules/`, or `.husky/_/` accidentally staged — these must never be committed (check against `.gitignore`).
- **Commit hygiene**: if the scope is a set of staged changes, note whether they'd read as one coherent logical change or should be split — this project's own commit history (see `git log`) favors small, single-purpose, Conventional Commit-style commits over large mixed ones.
