# Failure Triage, Log Diagnosis & Self-Healing Guide

This guide outlines standard recovery procedures when an operation fails or an application behaves unexpectedly.

## 1. Inspecting Operation Failures

When `operations.get` returns `status = "failed"`:
1. Check the `error_code` on the operation object:
   - `VALIDATION_FAILED`: Manifest or input parameter violated platform invariants.
   - `ARTIFACT_INVALID`: Manifest schema was invalid, entrypoint was missing, or migration checksum drifted.
   - `MIGRATION_FAILED`: SQL syntax error, constraint failure, or table lock in D1.
   - `HEALTH_CHECK_FAILED`: The deployed worker failed to respond to the health probe with HTTP 200 within timeout.
   - `PROVIDER_UNAVAILABLE`: Cloudflare or upstream service temporary degradation.
2. Query the operation step checkpoints:
   - Call `GET /v1/operations/:id/steps` or check step history.
   - Identify the exact phase where failure occurred (`ensure_database`, `migrate`, `deploy_worker`, `health_check`).
   - Examine the step `error_code` and `output` map for technical details.

---

## 2. Searching Application Runtime Logs

When customer application endpoints return 500 errors or unhandled exceptions:

### Using MCP `logs.search`:
```json
{
  "app_id": "app_01m2r...",
  "environment": "sandbox",
  "level": "error",
  "limit": 20
}
```

### Log Search Best Practices:
1. **Always filter by `app_id`**: Tenant isolation strictly requires `app_id`.
2. **Filter by `level`**: Use `error` to surface exceptions first, followed by `warn` or `info` to understand preceding context.
3. **Trace across Request-Id**: Every request logged includes `request_id: "req_..."`. Correlate customer failure reports to specific request IDs.

---

## 3. Automated Remediation Workflow

Once the error stack trace is identified:
1. **Identify the root cause in application code**:
   - Missing input validation.
   - Unhandled null/undefined fields.
   - Schema mismatch (code expected column not yet migrated).
2. **Apply targeted code fix**:
   - Keep changes concise and focused on the bug.
   - Ensure corresponding unit or handler tests are updated.
3. **Rebuild & Package Artifact**:
   - Run the application build script (e.g. `./scripts/build-artifact.sh`).
4. **Deploy Idempotently**:
   - Upload new artifact.
   - Deploy to sandbox using a new idempotency key.
   - Poll operation until `status == "succeeded"`.
5. **Verify Runtime Health**:
   - Invoke `/health` endpoint on the deployed URL.
   - Confirm healthy HTTP 200 response and verified log entries.
