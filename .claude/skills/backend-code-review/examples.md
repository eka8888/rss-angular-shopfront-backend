# Usage Examples

## 1. Before a routine commit (the everyday case)

You've just finished adding a field to the address update flow and you're about to commit.

```
/backend-code-review
```

No argument → reviews `git status` + unstaged + staged diff together. This is the same moment the `.husky/pre-commit` hook fires (lint-staged + typecheck), but this skill goes further — it reasons about architecture, security, and test coverage, not just formatting and types. A typical result for a small, clean change:

> **1. Executive Summary** — Adds an optional `label` field to address create/update. Validation, DTO, and mapper are updated consistently; one gap in test coverage.
> ...
> **9. Testing Gaps** — `tests/users/addresses.test.ts` has no case asserting `label` round-trips through create _and_ update; only create is covered.
> **10. Overall Score** — 7/10
> **11. Ready to Commit?** — Conditional: add the missing update-path test first.

## 2. Before opening a pull request, reviewing only what's staged

You've staged exactly the files you intend to commit and want to sanity-check _only_ that set, ignoring other unstaged work-in-progress in your working tree.

```
/backend-code-review staged
```

## 3. Reviewing against a target branch before opening the PR

You're on a feature branch several commits ahead of `main` and want the full cumulative diff reviewed, not just the latest commit.

```
/backend-code-review main
```

Expands to `git diff main...HEAD`. Useful right before running `gh pr create` — catches issues across the whole branch, including ones introduced in an earlier commit and never revisited.

## 4. Reviewing an already-open PR by number

A teammate opened PR #58 adding a `PATCH /users/me/addresses/:addressId/default-billing` retry mechanism, and you want a second opinion before approving.

```
/backend-code-review 58
```

Uses `gh pr diff 58` if the GitHub CLI is available and authenticated; otherwise the skill will say so and ask you to paste the diff instead of guessing.

## 5. Auditing an existing module, not a diff

No pending change at all — you just want a health check on a specific area, e.g. before you build on top of it.

```
/backend-code-review src/modules/users
```

Reviews the current state of every file under that path (not a diff), including cross-checking `users.address.routes.ts` against `openapi/paths.ts` for the schema-drift class of bug this project has hit before.

## 6. Natural-language invocation (no slash command)

The skill's `description`/`when_to_use` make it discoverable without typing the exact command:

> "Can you check if this is ready to commit?"
> "Review my changes before I open a PR."
> "Is the auth module still solid, security-wise?"

Any of these can trigger the same review automatically — the explicit `/backend-code-review` form is for when you want it deterministically, e.g. from a script or a habit at the end of every task.

## What a full report looks like (abbreviated)

```
1. Executive Summary
   Adds rate limiting to POST /auth/register and POST /auth/login via a new
   src/middleware/rate-limit.ts, wired into auth.routes.ts. Also updates
   docs/API_CONTRACT.md for the new 429 response. Scope is tight and the
   change is well-isolated.

2. Strengths
   - The test-env skip (env.NODE_ENV === 'test') is isolated in the
     middleware module itself rather than scattered as a conditional in
     auth.routes.ts, keeping the route wiring simple.
   - docs/API_CONTRACT.md was updated in the same change, not left to drift.

3. Critical Issues
   None found.

4. High Priority Issues
   None found.

5. Medium Priority Issues
   - src/middleware/rate-limit.ts:14 — the 429 response body's `details`
     field is hardcoded to `[]` rather than reusing the ErrorDetail[] type
     from shared/errors/app-error.ts; harmless today, but if `details` ever
     needs real content here it'll be easy to miss updating the type import.

6. Low Priority Suggestions
   - Consider a short comment on why 10 req/15 min specifically, for the
     next person who has to tune it.

7. Security Findings
   Rate limiting closes a real gap (credential stuffing / registration
   abuse) with no downside found. No new input surface introduced.

8. Performance Findings
   None — in-memory store, negligible overhead per request.

9. Testing Gaps
   tests/middleware/rate-limit.test.ts covers the limiter in isolation
   correctly. No test asserts the *route wiring* itself (that hitting
   /auth/login 11 times through the real app, not just the isolated
   limiter, actually returns 429) — worth one integration-level test.

10. Overall Score (/10)
    8/10

11. Ready to Commit?
    Yes — the one Medium item is a nice-to-have, not a blocker.
```
