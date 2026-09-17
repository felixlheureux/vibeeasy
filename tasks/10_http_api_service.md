# Task 10: Authoritative HTTP API Service & Stripe-like Conventions

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 4, 27, 28, 29, 34, 36, 67  
**Prerequisites:** Task 04, Task 05, Task 07, Task 09  

---

## 1. Objective

Implement the authoritative REST API server in `cmd/api` and `internal/platform/http` using Echo v5, enforce Stripe-like API conventions (UUIDv7 resource prefixes, `object` field, `Request-Id` response header, `Idempotency-Key`, cursor pagination, centralized error mapping with `next_actions`), and expose REST endpoints for apps, artifacts, deployments, operations, and logs.

---

## 2. Technical Requirements & Invariants

### 2.1 Centralized HTTP Error Handler
1. **Domain Isolation:** Handlers and services must never return Echo HTTP errors directly.
2. **Standard Public Error Shape:**
   ```json
   {
     "error": {
       "type": "invalid_request_error",
       "code": "ENVIRONMENT_BUSY",
       "message": "A deployment is already running.",
       "param": null,
       "request_id": "req_01K5M8Q5V9Y8E4J7TB2M7G6Y2A",
       "retryable": false,
       "details": {
         "environment_id": "env_01K...",
         "active_operation_id": "op_01K..."
       },
       "next_actions": [
         "operations.get"
       ]
     }
   }
   ```
3. **Broad Error Types:** `invalid_request_error`, `authentication_error`, `authorization_error`, `conflict_error`, `rate_limit_error`, `provider_error`, `api_error`.
4. **Internal Error Shielding:** Any unhandled Go error is logged with the `request_id` and internal cause, and returns `INTERNAL` (`500`) with safe generic message. Stack traces are never exposed.

### 2.2 Stripe-like API Conventions
1. **Response Headers:** `Request-Id: req_...` returned on EVERY response.
2. **Resource Identity:**
   - Every entity response includes `id` with standard prefix (`app_`, `env_`, `art_`, `dep_`, `op_`) and `object` type.
3. **Cursor Pagination:**
   - Query parameters: `limit` (default 20, max 100), `starting_after` (resource ID).
   - Envelope:
     ```json
     {
       "object": "list",
       "data": [...],
       "has_more": false,
       "url": "/v1/apps"
     }
     ```
4. **Asynchronous Mutating Actions:**
   - Explicit action route: `POST /v1/environments/:id/deploy`.
   - Requires `Idempotency-Key` header.
   - Returns `202 Accepted` with payload containing `operation` (`op_...`) and `deployment` (`dep_...`).

---

## 3. Package Structure

```text
internal/
├── platform/
│   └── http/
│       ├── server.go
│       ├── middleware.go
│       ├── errors.go
│       ├── pagination.go
│       └── response.go
├── apps/
│   ├── api.go
│   └── service.go
└── deployments/
    ├── api.go
    └── service.go
cmd/
└── api/
    └── main.go
```

---

## 4. Implementation Subtasks

- [x] **10.1 Implement Echo v5 Server & Middleware (`internal/platform/http`):**
  - Configure Echo v5 router.
  - Middlewares:
    - `RequestIDMiddleware`: Generate `req_...`, inject into context, set `Request-Id` response header.
    - `LoggingMiddleware`: Log HTTP method, path, status, duration, request_id, actor_id.
    - `AuthMiddleware`: Resolve bearer token into `identity.Actor`.
    - `OriginMiddleware`: Validate allowed origins for browser calls.
    - `RecoverMiddleware`: Catch panics, convert to `INTERNAL` error.

- [x] **10.2 Implement Centralized Error Handler (`internal/platform/http/errors.go`):**
  - Custom Echo HTTP error handler inspecting `*apperror.Error`.
  - Status mapping table:
    - `CodeAppNotFound`, `CodeWorkspaceNotFound` -> 404
    - `CodeEnvironmentBusy`, `CodeDeploymentAlreadyActive` -> 409
    - `CodeValidationFailed`, `CodeArtifactInvalid` -> 422
    - `CodeUnauthorized` -> 401
    - `CodeForbidden` -> 403
    - `CodeProviderRateLimited` -> 429
    - `CodeProviderUnavailable` -> 503
    - `CodeInternal` -> 500
  - Populate `next_actions` array for agent guidance.

- [x] **10.3 Implement Validation Formatter:**
  - Integrate `go-playground/validator/v10`.
  - Format field errors into structured `details.fields` map (`field_name -> error_description`).

- [x] **10.4 Implement REST Routes:**
  - `POST /v1/apps`: Create application.
  - `GET /v1/apps`: List applications (cursor pagination).
  - `GET /v1/apps/:id`: Get application details.
  - `POST /v1/artifacts`: Stream upload artifact archive, validate manifest, finalize.
  - `GET /v1/artifacts/:id`: Get artifact details.
  - `POST /v1/environments/:id/deploy`: Idempotent action creating deployment and triggering workflow (returns 202).
  - `GET /v1/operations/:id`: Inspect operation status and phase.
  - `GET /v1/operations/:id/steps`: Inspect operation step checkpoints.
  - `GET /v1/logs`: Tenant-scoped runtime log search.

---

## 5. Verification & Acceptance Criteria

1. **Contract Assertions:**
   - Every response contains `Request-Id: req_...`.
   - Every resource body includes `id` with matching prefix and `object` field.
2. **Central Error Handler Test:**
   - Triggering a known error (`ENVIRONMENT_BUSY`) returns 409 and matching JSON structure.
   - Triggering an unhandled panic returns 500 `INTERNAL` without exposing panic text.
3. **Pagination Test:**
   - Seed 5 apps, query with `limit=2` -> returns 2 items and `has_more: true`.
   - Query with `starting_after=<second_app_id>` -> returns next 2 items.
4. **Idempotent Deploy Test:**
   - `POST /v1/environments/env_1/deploy` with `Idempotency-Key: K1` returns 202 with `op_1`.
   - Repeating identical request with `Idempotency-Key: K1` returns 202 with identical `op_1`.
