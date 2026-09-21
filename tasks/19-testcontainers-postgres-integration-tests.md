# Task 19 — PostgreSQL 18 Integration Tests with Testcontainers

**Priority: P1 — execute immediately after Task 05**

## Goal

Make Testcontainers the single supported PostgreSQL integration-test mechanism for VibeEasy.

Database-backed tests must run against an ephemeral real PostgreSQL 18 instance created by the test suite. Remove the existing external test-database URL contract entirely.

There is **no `VIBEEASY_TEST_DATABASE_URL` fallback** after this task.

## Production-version alignment

VibeEasy production PostgreSQL is Neon. Neon supports PostgreSQL 18 and PostgreSQL 18 is the current production major we want to target.

Use PostgreSQL **18** for integration tests so local/CI database semantics match the production major version.

Use an official PostgreSQL 18 container image. Pin the image consistently according to repository dependency/version policy; do not silently test against a different PostgreSQL major.

If implementation discovers a concrete Neon/PostgreSQL-18 incompatibility, stop and surface it rather than quietly falling back to PostgreSQL 17.

## Dependency

Use the official Testcontainers Node PostgreSQL module:

```text
@testcontainers/postgresql
```

Add only the Testcontainers dependencies actually required by the repository.

Do not introduce a second custom Docker orchestration layer, shell-managed database lifecycle, or bespoke container wrapper when Testcontainers already owns that responsibility.

## Testing boundary

Adopt this classification consistently:

```text
unit test
→ no PostgreSQL/container dependency
→ deterministic local logic

PostgreSQL integration test
→ real PostgreSQL 18 through Testcontainers
→ real Drizzle/database behavior

provider/cloud acceptance
→ real GitHub / Cloudflare / Neon / other provider environment when provider behavior itself matters
```

A test that needs PostgreSQL is an integration test, not a unit test.

Do not mock Drizzle/PostgreSQL merely to keep a database-dependent test labeled as a unit test.

Unit tests may stub a narrow application/database-facing interface when the database semantics are not what the test is proving.

Use real PostgreSQL integration tests whenever behavior depends on things such as:

```text
foreign keys
unique constraints
transactions
rollback behavior
isolation/locking
idempotency conflicts
SQL semantics
Drizzle query behavior
migration correctness
```

## Test lifecycle

The normal integration-test command must:

```text
start PostgreSQL 18 Testcontainer
wait for readiness
obtain the generated connection URI
run the real committed Drizzle migrations
run integration tests
cleanly stop the container
```

Do not require developers or CI to pre-create a database, know a port, choose credentials, or export a database URL.

Prefer a shared PostgreSQL container for a Vitest integration-test run rather than starting one container per individual test. Keep test isolation explicit and deterministic.

Choose a simple isolation strategy that remains safe under the actual Vitest concurrency model, for example isolated databases/schemas per worker/suite or deliberate serialization where shared mutable database state would conflict.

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

After this task, absence of Docker/a supported container runtime should cause PostgreSQL integration tests to fail clearly rather than falling back to an external database URL.

Do not add another environment variable with the same purpose under a different name.

## Test organization

Keep database integration tests clearly identifiable from unit tests.

Prefer an explicit convention such as:

```text
*.test.ts                 unit/local test
*.integration.test.ts     PostgreSQL integration test
*.cloud.test.ts           real provider/cloud acceptance test
```

If the repository already has a stronger convention, preserve it and document the distinction instead of creating duplicate patterns.

The normal workspace test/check flow should still execute the intended integration coverage in CI. Do not accidentally make all PostgreSQL integration tests opt-in and then call ordinary CI green.

## Migrations are part of the test

Integration tests must initialize the container from the actual committed migrations.

Do not create test-only schema SQL that can drift from `packages/db/migrations`.

At least one focused test should prove that a completely empty PostgreSQL 18 database can apply the full migration chain successfully before application integration tests run.

## CI requirements

CI must provide a supported container runtime for Testcontainers and run the same integration-test path developers run locally.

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

- PostgreSQL integration tests start PostgreSQL 18 automatically
- the full committed migration chain applies to a fresh container
- integration tests receive their connection information only from the running Testcontainer
- no test path reads `VIBEEASY_TEST_DATABASE_URL`
- repository search finds no remaining active references to `VIBEEASY_TEST_DATABASE_URL`
- a real foreign-key/unique/transaction behavior is exercised against the containerized database
- container cleanup occurs after the test run
- ordinary CI runs the PostgreSQL integration suite
- unit tests remain runnable without starting PostgreSQL when executed as a focused unit-test subset

## Documentation impact

Update:

- `AGENTS.md` — PostgreSQL integration testing uses Testcontainers/PostgreSQL 18; DB-backed tests are integration tests
- `docs/local-development.md` — Docker/Testcontainers requirement; remove manual test DB URL setup
- any CI/testing documentation that still describes an external test PostgreSQL database

Do not update architecture docs unless this task uncovers a durable production architecture change; Testcontainers is a testing implementation choice, not production infrastructure.

## Verification

Run the focused unit and integration suites, then at minimum:

```bash
corepack pnpm check
```

Also prove the integration suite succeeds from a clean environment with **no `VIBEEASY_TEST_DATABASE_URL` set**.

Record the PostgreSQL image/version actually used in the completion report.

## Non-goals

- No fallback external database URL.
- No SQLite substitute for PostgreSQL tests.
- No Neon branch per ordinary integration test.
- No replacement of real provider/cloud acceptance tests with containers.
- No broad refactor of application services solely to accommodate Testcontainers.
- No unrelated dependency upgrades.
