# Task 19 — PostgreSQL 18 Tests with Testcontainers

**Priority: P1 — execute immediately after Task 05**

## Goal

Make Testcontainers the single supported PostgreSQL test mechanism for VibeEasy.

Any test that exercises code which needs PostgreSQL must run against an ephemeral real PostgreSQL 18 instance created by the test suite. Do not mock PostgreSQL, Drizzle, repositories, or database-facing services merely to preserve strict unit-test purity.

Remove the existing external test-database URL contract entirely.

There is **no `VIBEEASY_TEST_DATABASE_URL` fallback** after this task.

## Production-version alignment

VibeEasy production PostgreSQL is Neon. Neon supports PostgreSQL 18 and PostgreSQL 18 is the current production major we want to target.

Use PostgreSQL **18** for tests so local/CI database semantics match the production major version.

Use an official PostgreSQL 18 container image. Pin the image consistently according to repository dependency/version policy; do not silently test against a different PostgreSQL major.

If implementation discovers a concrete Neon/PostgreSQL-18 incompatibility, stop and surface it rather than quietly falling back to PostgreSQL 17.

## Dependency

Use the official Testcontainers Node PostgreSQL module:

```text
@testcontainers/postgresql
```

Add only the Testcontainers dependencies actually required by the repository.

Do not introduce a second custom Docker orchestration layer, shell-managed database lifecycle, or bespoke container wrapper when Testcontainers already owns that responsibility.

## Testing rule: real database whenever the test needs a database

The important rule is behavioral, not taxonomic:

> If the test needs PostgreSQL to exercise the real code path, use PostgreSQL 18 through Testcontainers.

A test may still be called a unit test by the existing suite/convention if that is convenient. Do not distort application design or add mocks simply to satisfy a textbook definition of "unit test."

Use pure local tests when the code under test is naturally pure/local and does not need the database.

When the real code path uses PostgreSQL, prefer the real database even for small focused tests.

Do **not** introduce fake repositories, fake Drizzle clients, in-memory database substitutes, or hand-written database stubs as the default testing strategy.

Database/provider mocks are allowed only when there is a concrete reason the real dependency cannot reasonably be used in that test and the mock is testing a distinct boundary behavior. Such exceptions must be narrow and justified; they must not become the normal application-service testing pattern.

Use real PostgreSQL whenever behavior touches or depends on things such as:

```text
application services that read/write platform state
foreign keys
unique constraints
transactions
rollback behavior
isolation/locking
idempotency conflicts
SQL semantics
Drizzle queries
migration correctness
provider-failure recovery that persists/reloads database state
membership/authorization backed by database state
```

The goal is to test the code VibeEasy actually runs, against the database engine it actually targets.

## Provider/cloud boundary

Testcontainers covers PostgreSQL only. It does not replace real provider/cloud acceptance tests.

Keep this distinction:

```text
pure/local behavior
→ ordinary focused test, no infrastructure when none is needed

code path needs PostgreSQL
→ real PostgreSQL 18 via Testcontainers

GitHub / Cloudflare / Neon provider behavior itself
→ focused real provider/cloud acceptance where appropriate
```

Do not mock PostgreSQL just because another remote provider in the same service is mocked. It is acceptable to combine a real Testcontainers PostgreSQL database with a narrow fake remote-provider boundary when the test is specifically exercising local durable state/recovery around that provider call.

## Test lifecycle

The normal database-backed test path must:

```text
start PostgreSQL 18 Testcontainer
wait for readiness
obtain the generated connection URI
run the real committed Drizzle migrations
run tests
cleanly stop the container
```

Do not require developers or CI to pre-create a database, know a port, choose credentials, or export a database URL.

Prefer sharing a PostgreSQL container across a Vitest test run rather than starting one container per individual test. Keep state isolation explicit and deterministic.

Choose a simple isolation strategy that remains safe under the actual Vitest concurrency model, for example isolated databases/schemas per worker/suite, truncation/reset helpers, or deliberate serialization where shared mutable state would conflict.

Optimize fixture/reset strategy before introducing mocks merely for speed.

Do not make tests order-dependent.

## Remove `VIBEEASY_TEST_DATABASE_URL`

Delete the `VIBEEASY_TEST_DATABASE_URL` contract everywhere it exists, including as applicable:

```text
code
test setup
package scripts
CI
README.md
docs/local-development.md
AGENTS.md
example env files
comments
```

After this task, absence of Docker/a supported container runtime should cause PostgreSQL-backed tests to fail clearly rather than falling back to an external database URL.

Do not add another environment variable with the same purpose under a different name.

## Test organization

Clear naming is useful, but naming must not drive unnecessary mocking.

If convenient, use conventions such as:

```text
*.test.ts                 focused tests; may use Testcontainers when the real path needs PostgreSQL
*.integration.test.ts     broader PostgreSQL/component integration tests
*.cloud.test.ts           real provider/cloud acceptance tests
```

Do not move a useful focused test into a fake/mock architecture merely because `*.test.ts` was previously thought of as "unit only."

If the repository already has a stronger convention, preserve it unless it conflicts with the core rule that DB-backed code uses the real database.

The normal workspace test/check flow should execute the intended PostgreSQL coverage in CI. Do not accidentally make database-backed tests opt-in and then call ordinary CI green.

## Migrations are part of the test

Database-backed tests must initialize PostgreSQL from the actual committed migrations.

Do not create test-only schema SQL that can drift from `packages/db/migrations`.

At least one focused test should prove that a completely empty PostgreSQL 18 database can apply the full migration chain successfully before application database tests run.

## CI requirements

CI must provide a supported container runtime for Testcontainers and run the same PostgreSQL-backed test path developers run locally.

Remove any CI-managed PostgreSQL service/database configuration made obsolete by Testcontainers.

Do not keep two database-test architectures alive "just in case."

If the selected GitHub Actions runner already provides Docker, use it directly rather than provisioning unnecessary nested infrastructure.

## Local developer experience

The expected setup becomes:

```text
Node/pnpm installed
Docker or another Testcontainers-supported container runtime available
corepack pnpm test/check
```

No local PostgreSQL installation and no test database URL should be required.

Error messages when no container runtime is available should make that requirement obvious.

## Tests / acceptance criteria

Prove at least:

- PostgreSQL-backed tests start PostgreSQL 18 automatically
- the full committed migration chain applies to a fresh container
- database-backed tests receive connection information only from the running Testcontainer
- no test path reads `VIBEEASY_TEST_DATABASE_URL`
- repository search finds no remaining active references to `VIBEEASY_TEST_DATABASE_URL`
- existing DB-dependent tests use real PostgreSQL instead of DB mocks/fakes
- at least one focused application-service test that reads/writes platform state uses the real Testcontainer database
- a real foreign-key/unique/transaction behavior is exercised against the containerized database
- container cleanup occurs after the test run
- ordinary CI runs the PostgreSQL-backed tests
- focused tests that genuinely do not need PostgreSQL remain runnable without starting it

## Documentation impact

Update:

- `AGENTS.md` — if a test needs PostgreSQL, use real PostgreSQL 18 via Testcontainers; do not mock DB behavior by default
- `docs/local-development.md` — Docker/Testcontainers requirement; remove manual test DB URL setup
- any CI/testing documentation that still describes an external test PostgreSQL database

Do not update architecture docs unless this task uncovers a durable production architecture change; Testcontainers is a testing implementation choice, not production infrastructure.

## Verification

Run the focused pure/local and PostgreSQL-backed suites, then at minimum:

```bash
corepack pnpm check
```

Also prove the PostgreSQL-backed suite succeeds from a clean environment with **no `VIBEEASY_TEST_DATABASE_URL` set**.

Record the PostgreSQL image/version actually used in the completion report.

## Non-goals

- No fallback external database URL.
- No SQLite/in-memory substitute for PostgreSQL tests.
- No fake repository/Drizzle layer solely for unit-test purity.
- No Neon branch per ordinary test run.
- No replacement of real provider/cloud acceptance tests with containers.
- No broad refactor of application services solely to accommodate Testcontainers.
- No unrelated dependency upgrades.
