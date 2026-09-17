# Error Handling Architecture

This document defines the platform error handling philosophy and contract.

---

## 1. Core Principles

1. **Idiomatic Go Internally**: Functions return standard `error` interfaces.
2. **Structured Externally**: APIs return structured, Stripe-like JSON error responses.
3. **Transport-Independent**: Business logic and domain services do not depend on HTTP status codes or Echo types.
4. **Information Security**: Never expose raw database errors, SQL syntax failures, internal paths, or Cloudflare/AWS SDK details to public callers.

---

## 2. Application Error Structure (`internal/apperror`)

```go
type Code string

type Error struct {
    Code      Code
    Message   string
    Cause     error
    Retryable bool
    Details   map[string]any
}
```

- **`Code`**: Stable, machine-readable platform code (e.g. `APP_NOT_FOUND`, `MIGRATION_FAILED`).
- **`Message`**: Safe, human-understandable description intended for agents and developers.
- **`Cause`**: Internal technical error preserved for server logs (not returned in public JSON).
- **`Retryable`**: Metadata indicating whether the client can retry safely.
- **`Details`**: Optional map providing validation errors or missing parameter names.

---

## 3. Expected vs. Unexpected Failures

### Expected Domain Failures
Use typed application errors with clear business semantics:
```go
if existing != nil {
    return apperror.New(
        apperror.CodeAppSlugAlreadyExists,
        fmt.Sprintf("an app with slug %q already exists in this workspace", cmd.Slug),
    )
}
```

### Unexpected Technical Errors
Use standard Go wrapping (`fmt.Errorf("...: %w", err)`). Do not wrap every low-level error into `apperror.Internal` deep in the call stack. The outer HTTP/MCP boundary catches unknown errors and formats them into an internal server error.

---

## 4. HTTP Error Mapping

The centralized error handler (`internal/platform/http/errors.go`) maps application error codes to HTTP status codes:

| Error Code | HTTP Status | Error Type |
|---|---|---|
| `VALIDATION_FAILED` | 422 | `invalid_request_error` |
| `INVALID_ID` | 422 | `invalid_request_error` |
| `ARTIFACT_INVALID` | 422 | `invalid_request_error` |
| `APP_NOT_FOUND` | 404 | `not_found_error` |
| `WORKSPACE_NOT_FOUND` | 404 | `not_found_error` |
| `ARTIFACT_NOT_FOUND` | 404 | `not_found_error` |
| `APP_SLUG_ALREADY_EXISTS` | 409 | `conflict_error` |
| `IDEMPOTENCY_CONFLICT` | 409 | `idempotency_error` |
| `ENVIRONMENT_BUSY` | 409 | `conflict_error` |
| `UNAUTHORIZED` | 401 | `authentication_error` |
| `FORBIDDEN` | 403 | `authorization_error` |
| `MIGRATION_FAILED` | 422 | `api_error` |
| `PROVIDER_UNAVAILABLE` | 503 | `api_error` |
| `INTERNAL` | 500 | `api_error` |

### Public JSON Error Payload
```json
{
  "error": {
    "type": "invalid_request_error",
    "code": "VALIDATION_FAILED",
    "message": "Field 'name' is required",
    "param": "name",
    "request_id": "req_01m2r0ecybf55arrmfw5xyjxsa",
    "retryable": false
  }
}
```
Every error response includes the originating `request_id` to correlate client errors with server logs.
