# Task 02: Error Handling Architecture & Core Primitives

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 34, 36, 75  
**Prerequisites:** Task 01  

---

## 1. Objective

Implement the platform error handling architecture (`internal/apperror`), the Stripe-like public ID system based on UUIDv7 with domain resource prefixes (`internal/platform/id`), the request ID generator and propagation helpers, and the deterministic Clock interface (`internal/platform/clock`).

---

## 2. Technical Requirements & Invariants

### 2.1 Error Handling Philosophy
1. **Domain Isolation:** Application services and domain logic must NEVER return HTTP-specific errors (no Echo HTTP errors).
2. **Expected vs Unexpected:**
   - Expected operational failures return typed `*apperror.Error`.
   - Unexpected technical failures (e.g. database disconnect, serialization bug) use standard wrapping `fmt.Errorf("context: %w", err)`.
   - The outer boundary maps any non-`*apperror.Error` to code `INTERNAL`.
3. **Safe Messages:** `Message` is safe for public exposure. Technical errors reside in `Cause` and are logged, never exposed to clients.
4. **Retry Semantics:** `Retryable: bool` explicitly tells queue workers and API clients if a retry is warranted.

### 2.2 Public ID System
1. **Underlying Format:** Standard RFC 9562 UUIDv7 generated via `google/uuid.NewV7()`.
2. **Database Storage:** Native PostgreSQL `uuid` columns.
3. **Public Wire Representation:** Stable prefix + compact URL-safe Base32 / Crockford Base32 encoding (lowercase, no padding).
4. **Registered Prefixes:**
   - `usr_`: User
   - `wsp_`: Workspace
   - `app_`: Application
   - `env_`: Environment
   - `art_`: Artifact
   - `bld_`: Build
   - `dep_`: Deployment
   - `op_`: Operation
   - `dom_`: Domain
   - `sec_`: Secret
   - `evt_`: Event
   - `job_`: Job
   - `req_`: Request
5. **Strict Validation:** Parsing validates prefix against target type. E.g. passing `dep_...` to an endpoint expecting `app_...` must immediately yield an `INVALID_ID` error before hitting the database.

### 2.3 Clock Interface
Abstract `time.Now()` to allow deterministic unit and integration tests (advancing time, testing timeouts, testing lease expiration without real sleeps).

---

## 3. Package Structure

```text
internal/
├── apperror/
│   ├── codes.go
│   ├── error.go
│   └── error_test.go
└── platform/
    ├── clock/
    │   ├── clock.go
    │   └── mock.go
    └── id/
        ├── id.go
        ├── prefixes.go
        └── id_test.go
```

---

## 4. Implementation Subtasks

- [x] **2.1 Implement `internal/apperror`:**
  - Define `type Code string` and all platform error codes:
    ```go
    const (
        CodeAppNotFound            Code = "APP_NOT_FOUND"
        CodeWorkspaceNotFound      Code = "WORKSPACE_NOT_FOUND"
        CodeEnvironmentBusy        Code = "ENVIRONMENT_BUSY"
        CodeArtifactNotFound       Code = "ARTIFACT_NOT_FOUND"
        CodeArtifactInvalid        Code = "ARTIFACT_INVALID"
        CodeDeploymentAlreadyActive Code = "DEPLOYMENT_ALREADY_ACTIVE"
        CodeDeploymentFailed       Code = "DEPLOYMENT_FAILED"
        CodeHealthCheckFailed      Code = "HEALTH_CHECK_FAILED"
        CodeMigrationFailed        Code = "MIGRATION_FAILED"
        CodeDomainNotVerified      Code = "DOMAIN_NOT_VERIFIED"
        CodeDomainUnavailable      Code = "DOMAIN_UNAVAILABLE"
        CodeEmailNotConfigured     Code = "EMAIL_NOT_CONFIGURED"
        CodePaymentsNotConfigured  Code = "PAYMENTS_NOT_CONFIGURED"
        CodeSecretNotFound         Code = "SECRET_NOT_FOUND"
        CodeSpendingLimitReached   Code = "SPENDING_LIMIT_REACHED"
        CodeProviderUnavailable    Code = "PROVIDER_UNAVAILABLE"
        CodeProviderRateLimited    Code = "PROVIDER_RATE_LIMITED"
        CodeValidationFailed       Code = "VALIDATION_FAILED"
        CodeIdempotencyConflict    Code = "IDEMPOTENCY_CONFLICT"
        CodeUnauthorized           Code = "UNAUTHORIZED"
        CodeForbidden              Code = "FORBIDDEN"
        CodeInvalidID              Code = "INVALID_ID"
        CodeInternal               Code = "INTERNAL"
    )
    ```
  - Define struct:
    ```go
    type Error struct {
        Code      Code           `json:"code"`
        Message   string         `json:"message"`
        Cause     error          `json:"-"`
        Retryable bool           `json:"retryable"`
        Details   map[string]any `json:"details,omitempty"`
    }
    ```
  - Implement `Error()`, `Unwrap()`, constructors `New(...)`, `Wrap(...)`, `NotFound(...)`, `Validation(...)`.
  - Unit tests verifying unwrap chains, string representations, and constructor helpers.

- [x] **2.2 Implement Prefixed UUIDv7 Generator & Parser (`internal/platform/id`):**
  - Define prefix constants (`PrefixUser = "usr_"`, `PrefixApp = "app_"`, etc.).
  - Implement `New(prefix string) (string, error)` generating UUIDv7, encoding to base32/hex, prepending prefix.
  - Implement `MustNew(prefix string) string`.
  - Implement `Parse(expectedPrefix, rawID string) (uuid.UUID, error)` validating prefix and decoding the UUID bytes.
  - Implement `Format(prefix string, u uuid.UUID) string`.
  - Implement `NewRequestID() string` generating `req_...`.
  - Comprehensive unit tests:
    - Roundtrip from UUID -> Prefixed string -> UUID.
    - Lexicographical sort order matches chronological creation order (UUIDv7 property).
    - Rejecting mismatched prefix (e.g. parsing `usr_...` as `app_...`).
    - Rejecting malformed IDs, invalid lengths, invalid characters.

- [x] **2.3 Implement Deterministic Clock (`internal/platform/clock`):**
  - Interface:
    ```go
    type Clock interface {
        Now() time.Time
        Since(t time.Time) time.Duration
        Sleep(d time.Duration)
    }
    ```
  - `RealClock` implementation backed by standard `time` package.
  - `MockClock` / `FrozenClock` implementation for unit tests with `Advance(d time.Duration)`, `Set(t time.Time)`.

---

## 5. Verification & Acceptance Criteria

1. **Exhaustive ID Tests:**
   - Test generating 1,000 IDs and verifying strictly monotonic sort order.
   - Test parsing valid IDs with proper prefix returns correct UUID bytes.
   - Test invalid prefix returns `apperror.CodeInvalidID`.
2. **Error Unwrap Tests:**
   - `errors.Is` and `errors.As` work correctly across wrapped unexpected errors and platform `*apperror.Error`.
3. **Zero External HTTP Leak:**
   - Ensure `internal/apperror` does not import `net/http` or `github.com/labstack/echo/v5`.
