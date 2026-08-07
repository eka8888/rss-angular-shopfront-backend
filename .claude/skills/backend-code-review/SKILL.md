---
name: backend-code-review
description: Strict, senior-level backend code review for this Node.js/Express 5/TypeScript/Prisma/PostgreSQL project (shopfront-api), run before every commit or pull request. Reviews layered architecture (Controller→Service→Repository), API design (Zod validation, OpenAPI consistency), Prisma/database usage, JWT/Helmet/rate-limiting security, performance, code quality, test coverage, and git hygiene (unrelated changes, debug code, temp files). Produces an 11-section structured report ending in a numeric score and a Ready to Commit verdict.
when_to_use: Use when the user asks to review changes before committing, review a diff or pull request, run a backend/code review, check whether code is ready to commit or merge, or audit recent changes for architecture, security, or quality issues in this backend.
argument-hint: '[path | staged | diff | PR number — omit to review current uncommitted changes]'
arguments: [scope]
allowed-tools: Read, Grep, Glob, Bash(git status*), Bash(git diff*), Bash(git log*), Bash(npm run lint*), Bash(npm run typecheck*), Bash(npm run format:check*)
disallowed-tools: Edit, Write, NotebookEdit
---

# Backend Code Review

Strict, objective, production-oriented review of this repository's backend changes. This skill **only reports** — `disallowed-tools` blocks Edit/Write/NotebookEdit so it structurally cannot "helpfully" start fixing things instead of reporting them. If the user wants fixes applied after reading the report, that's a separate follow-up action, not part of this skill.

Do not praise anything without a concrete, specific justification. Do not soften findings to be polite. Explain trade-offs where a finding has a real one — not every finding does, and inventing a trade-off for something with none is its own kind of dishonesty. Prefer simple, maintainable solutions in every recommendation; do not suggest enterprise patterns (DI containers, CQRS, event buses, hexagonal architecture) this project has deliberately avoided unless the finding is specifically that their absence is now causing a real problem.

## Determining scope

Read `$ARGUMENTS`:

- **No argument** → review the current uncommitted changes: `git status --short` + `git diff` (unstaged) + `git diff --staged` (staged). This is the default, everyday "am I ready to commit" invocation.
- **`staged`** → review only `git diff --staged`.
- **`diff`** or a **branch/ref name** (e.g. `main`) → review `git diff <ref>...HEAD`.
- **A file or directory path** → review that path's current state directly (not a diff) — useful for auditing an area of the codebase, not just a pending change.
- **A number** (e.g. `247`) → treat as a PR number; use `gh pr diff <number>` if the `gh` CLI is available and authenticated, otherwise say so plainly and fall back to asking the user for the diff.

Always run `git status --short` first regardless of scope, so the report's Git section (see below) has real data.

## How to review

Work through every category in [reference.md](reference.md) against the actual changed/reviewed code — it contains this project's specific architectural conventions (not generic advice) for Architecture, API Design, Database, Security, Performance, Code Quality, and Testing, plus the Git-hygiene checks. Read that file before producing a report; it is the substance of this skill, this file is only the entry point and report contract.

Ground every finding in the actual code: cite `file:line`, quote the offending code or describe the concrete failure scenario (what input/state triggers it, what breaks), and state why it matters in production — not "this could be a problem" but what actually goes wrong. A finding you cannot point at a specific location for is not a finding, it's a vague impression; leave it out or go verify it.

Run `npm run typecheck`, `npm run lint`, and `npm run format:check` as part of the review when the scope includes source files — their pass/fail state is itself evidence for the report, not just a formality. Do not run `npm test` automatically (it requires a reachable PostgreSQL instance that may not be available in every context this skill runs in); note in the report whether it was run, and if not, say explicitly that test results are unverified rather than silently omitting the caveat.

## Report format

Produce exactly these 11 sections, in this order, every time:

1. **Executive Summary** — 2-4 sentences: what changed, and the headline verdict. No hedging filler.
2. **Strengths** — only include specific, justified items ("X correctly does Y, which avoids Z" — not "good use of TypeScript"). If there's genuinely nothing notable beyond baseline competence, say so rather than padding.
3. **Critical Issues** — data loss, security breach, auth bypass, broken production functionality. Empty list is a real, positive result — state "None found" plainly, don't manufacture a critical issue to avoid an empty section.
4. **High Priority Issues** — real bugs, security gaps short of a breach, correctness problems that will bite in production but aren't catastrophic.
5. **Medium Priority Issues** — design/maintainability problems, inconsistencies with this project's established patterns (see reference.md), missing error handling on realistic edge cases.
6. **Low Priority Suggestions** — style, naming, minor duplication, small polish items.
7. **Security Findings** — even if already covered above, summarize the security posture specifically against the OWASP-relevant checks in reference.md (authn/authz, input validation, JWT handling, rate limiting, Helmet config, sensitive data exposure). State plainly if there's nothing beyond what's already listed.
8. **Performance Findings** — N+1 queries, missing indexes, blocking calls, unnecessary work in hot paths. Cite the query/loop, not a generality.
9. **Testing Gaps** — specific untested scenarios (which file, which function, which edge case), not "add more tests."
10. **Overall Score (/10)** — calibrate against this scale, don't grade on a curve:
    - **9-10**: production-ready, zero Critical/High issues, tests cover the realistic edge cases.
    - **7-8**: solid, no Critical issues, but real High-priority items to fix first.
    - **5-6**: functional but has genuine gaps — the kind of PR that needs a real revision pass.
    - **1-4**: Critical issues present, or the change is fundamentally not production-appropriate yet.
11. **Ready to Commit?** — a direct **Yes**, **No**, or **Conditional**, tied mechanically to the sections above: any Critical issue → No. Any High issue → Conditional (name exactly which ones block it). Otherwise → Yes, optionally noting that Low suggestions remain open.

For usage patterns and full worked examples, see [examples.md](examples.md).
