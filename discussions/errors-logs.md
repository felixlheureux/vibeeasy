Yes. I’d treat this as an **architecture contract before adding Sentry**, because Sentry should consume our error model—not become our error model.

The design I’d lock in is:

```text
operation
   │
   ├── trace/span        what took time?
   ├── structured events what meaningful state changed?
   └── typed error       why did it fail and what can caller do?
```

OpenTelemetry explicitly distinguishes duration-bearing operations from point-in-time events/state changes, and Cloudflare recommends structured JSON logs because those fields are directly queryable. ([OpenTelemetry][1])

## 1. Four IDs, with very different meanings

This is foundational:

```text
request_id    = one HTTP/MCP request
trace_id      = one execution trace/attempt
operation_id  = one logical VibeEasy operation
error_id      = one specific error occurrence
```

For example:

```text
workspace.ensure
operation_id = op_123

first attempt:
  request_id = req_a
  trace_id   = trace_a

retry:
  request_id = req_b
  trace_id   = trace_b

failure:
  error_id   = err_789
```

The **operation ID survives retries, Workflows and asynchronous boundaries**.

That gives you something meaningful to search when somebody says:

> My deployment failed.

A deployment Workflow, GitHub call and Cloudflare provisioning call can all carry the same `operation_id`.

---

# 2. One canonical error type

There should not be:

```text
REST errors
MCP errors
control-panel errors
Sentry errors
```

There is one VibeEasy error.

Something conceptually like:

```ts
type RetryStrategy =
  | "never"
  | "safe"
  | "backoff"
  | "inspect_first"
  | "after_user_action";

type VibeError = {
  code: ErrorCode;

  title: string;
  detail: string;

  retry: RetryStrategy;
  nextAction?: string;

  operationId?: string;
  errorId: string;

  safeContext?: Record<string, unknown>;

  cause?: unknown; // INTERNAL ONLY
};
```

But I would **not instantiate all the metadata manually**.

Have a registry:

```ts
const errorDefinitions = {
  "workspace.start_failed": {
    status: 503,
    title: "Development environment could not start",
    retry: "backoff",
    report: true,
  },

  "workspace.busy": {
    status: 409,
    title: "Development environment is busy",
    retry: "backoff",
    report: false,
  },

  "execution.outcome_unknown": {
    status: 504,
    title: "Command outcome is unknown",
    retry: "inspect_first",
    report: false,
  },

  "app.not_found": {
    status: 404,
    title: "Project not found",
    retry: "never",
    report: false,
  },
} satisfies ErrorDefinitions;
```

Then code throws:

```ts
throw vibeError(
  "workspace.start_failed",
  {
    operationId,
    detail: "The development environment did not become ready.",
  },
  cause,
);
```

That means retry semantics, HTTP mapping and reporting policy can't drift.

---

# 3. Error codes are contracts; messages are not

Agents should react to:

```text
workspace.busy
```

not parse:

> “Looks like your development environment is currently unavailable.”

Messages can evolve.

Codes stay stable.

I'd use semantic codes:

```text
auth.unauthorized
auth.forbidden

request.invalid

app.not_found
app.conflict

workspace.busy
workspace.start_failed
workspace.recovery_failed

execution.failed
execution.timeout
execution.outcome_unknown

source.unavailable
source.checkpoint_failed

preview.unavailable
preview.invalid_session

deployment.build_failed
deployment.provision_failed
deployment.healthcheck_failed

capability.setup_required
capability.unavailable

provider.rate_limited

internal.unexpected
```

Notice I would **not** make public codes:

```text
github.create_repo_failed
cloudflare.sandbox_broken
resend.timeout
```

Those are implementation details.

Instead:

```text
code = source.provision_failed

provider = github
provider_operation = create_repository
```

internally.

Then you can replace GitHub someday without changing the public protocol.

---

# 4. Retry semantics are extremely important for an LLM

This is where VibeEasy can be much better than normal APIs.

Every recoverable error should tell the model what kind of recovery is safe.

### Safe retry

```json
{
  "code": "provider.rate_limited",
  "retry": "backoff"
}
```

### User action needed

```json
{
  "code": "capability.setup_required",
  "retry": "after_user_action",
  "next_action": "Ask the user to complete payment setup."
}
```

### Dangerous retry

This one matters for `workspace.exec`:

```json
{
  "code": "execution.outcome_unknown",
  "retry": "inspect_first",
  "detail": "The command may have started before the connection timed out.",
  "next_action": "Inspect process state or the intended side effect before retrying."
}
```

That's vastly better than:

```text
500 timeout
```

and it directly reinforces our agent-efficiency design.

---

# 5. REST should use standard Problem Details

For REST I'd use RFC 9457 `application/problem+json` rather than inventing a VibeEasy envelope. RFC 9457 exists specifically to provide machine-readable HTTP error details and supports extension fields for application-specific information. ([RFC Éditeur][2])

Example:

```json
{
  "type": "https://docs.vibeeasy.dev/problems/workspace-start-failed",
  "title": "Development environment could not start",
  "status": 503,
  "detail": "The development environment did not become ready.",
  "instance": "urn:vibeeasy:error:err_789",

  "code": "workspace.start_failed",
  "operation_id": "op_123",
  "retry": "backoff",
  "next_action": "Retry workspace.ensure in a few seconds."
}
```

The important part:

**never expose**

```text
Cloudflare exception
provider response body
stack trace
internal SQL
secret
container internals
```

in `detail`.

RFC 9457 itself recommends that `detail` help the client correct the problem rather than carry debugging information. ([RFC Éditeur][3])

---

# 6. MCP maps the same error into a tool error

For MCP:

```text
workspace.ensure(...)
        ↓
same application service
        ↓
VibeError
        ↓
MCP adapter
```

MCP tool failures should use `isError: true`; that's how the official SDK exposes tool failures so the model can observe them and potentially recover. ([MCP TypeScript SDK][4])

For example:

```json
{
  "isError": true,
  "content": [
    {
      "type": "text",
      "text": "Development environment is busy. Retry in a few seconds. [workspace.busy]"
    }
  ]
}
```

The model doesn't need:

```text
Error: DurableObjectError at foo.ts:412...
```

And a distinction I would enforce:

```text
MCP protocol failure
= malformed MCP request / protocol problem

Tool error
= VibeEasy operation failed normally
```

Don't turn normal domain failures into JSON-RPC errors.

---

# 7. Human UI maps the same error again

Control panel:

```text
Development couldn't start

VibeEasy couldn't start the development environment.
Try again in a few seconds.

[Retry]

Error reference: err_789
```

That reference is very useful when a friend messages you:

> it broke, error `err_789`

You search Sentry/Cloudflare:

```text
error_id = err_789
```

Done.

No giant stack trace in the UI.

---

# 8. Logs need one strict JSON schema

I'd create one logger, probably:

```text
packages/observability/
```

and prohibit random `console.log()` throughout platform code.

Usage:

```ts
logger.info("workspace.ready", {
  operationId,
  appId,
  workspaceId,
  durationMs: 8421,
});
```

It emits something like:

```json
{
  "level": "info",
  "event": "workspace.ready",

  "service": "platform",
  "environment": "production",
  "release": "df9c28e",

  "request_id": "req_a",
  "trace_id": "trace_a",
  "operation_id": "op_123",

  "actor_id": "usr_456",
  "workspace_id": "wsp_456",
  "app_id": "app_456",

  "duration_ms": 8421
}
```

Cloudflare recommends logging structured objects rather than embedding data inside strings precisely because structured fields become filterable dimensions. ([Cloudflare Docs][5])

Bad:

```ts
console.log(`started sandbox for ${appId}`);
```

Good:

```ts
logger.info("sandbox.started", {
  appId,
  sandboxId,
});
```

---

# 9. Common fields

I'd standardize these now:

```text
level
event

service
environment
release

request_id
trace_id
operation_id
attempt

actor_id
workspace_id
app_id
deployment_id

duration_ms
outcome

error_id
error_code

provider
provider_operation
provider_request_id

resource_type
resource_id
```

Not every event has every field.

But never invent:

```text
appId
app_id
application
applicationId
```

in different places.

Pick one convention.

I strongly prefer snake_case in emitted telemetry because it's language-neutral.

---

# 10. Don't turn every operation into two logs

This is an easy observability mistake:

```text
workspace.ensure.start
workspace.ensure.complete

github.call.start
github.call.complete

db.call.start
db.call.complete
```

You end up with garbage.

Use a **span** for things with duration:

```text
workspace.ensure
  ├─ source.restore
  ├─ sandbox.start
  ├─ dependencies.install
  └─ dev_server.ready
```

And log meaningful events/state transitions:

```text
workspace.created
workspace.ready
workspace.failed
workspace.destroyed

deployment.queued
deployment.activated
deployment.failed

maintenance.orphan_detected
maintenance.resource_deleted
```

OpenTelemetry's guidance follows exactly this split: operations with duration belong in spans; lifecycle moments and state changes are events. ([OpenTelemetry][1])

---

# 11. Errors should be logged exactly once

Another rule I'd put in `AGENTS.md`:

> **Never catch → log → rethrow.**

Bad:

```ts
try {
  await github.createRepo();
} catch (error) {
  logger.error(error);
  throw error;
}
```

Then service logs it.

Then Hono logs it.

Then Sentry logs it.

One actual failure becomes four events.

Instead:

```ts
try {
  await github.createRepo();
} catch (cause) {
  throw vibeError(
    "source.provision_failed",
    {
      safeContext: {
        provider: "github",
        providerOperation: "create_repository",
      },
    },
    cause,
  );
}
```

It accumulates context.

Then at the **top-level error boundary**:

```text
VibeError
   ↓
capture once
   ↓
structured log
   ↓
Sentry if report=true
   ↓
REST/MCP response
```

Much cleaner.

---

# 12. Expected errors should NOT pollute Sentry

These aren't bugs:

```text
request.invalid
auth.unauthorized
app.not_found
workspace.busy
capability.setup_required
```

They may produce telemetry, but they shouldn't open Sentry issues.

Something like:

| Failure                      |         Log |     Sentry |
| ---------------------------- | ----------: | ---------: |
| Invalid request              |        info |         No |
| Unauthorized                 |   info/warn |         No |
| Not found                    |        info |         No |
| Conflict/busy                |        info |         No |
| Provider rate limit handled  |        warn | Usually no |
| Provider unexpected 5xx      |       error |        Yes |
| Workspace unexpectedly fails |       error |        Yes |
| Broken invariant             | error/fatal |        Yes |
| Unknown exception            |       error |        Yes |

Otherwise beta traffic will bury actual defects.

OpenTelemetry similarly treats error recording based on whether the operation itself actually failed, rather than assuming every unusual HTTP status automatically represents a system error. ([OpenTelemetry][6])

---

# 13. Error grouping should use code, not message

Sentry fingerprint conceptually:

```text
workspace.start_failed
```

perhaps plus:

```text
provider
provider_operation
```

Not:

```text
"Container abc127 failed to start after 30481ms"
```

or you'll get one issue per variation.

The useful Sentry issue becomes:

```text
workspace.start_failed

32 events
8 users
release df9c28e
provider cloudflare_sandbox
```

That's actionable.

---

# 14. Sensitive logging needs an allowlist

This is critical.

Don't implement:

```ts
delete headers.authorization;
delete headers.cookie;
```

and assume everything else is safe.

Use an allowlist.

Never log by default:

```text
authorization
cookies
OAuth tokens
GitHub tokens
Sandbox access tokens
provider credentials

environment variable values

request bodies

user prompts
LLM conversations

source code

raw stdout/stderr

email addresses
names

full URLs containing query strings/tokens
```

Especially `workspace.exec`.

Don't log:

```text
pnpm some-command --token abc123...
```

Instead:

```json
{
  "event": "execution.completed",
  "executable": "pnpm",
  "exit_code": 0,
  "duration_ms": 1832
}
```

Raw command/output remains accessible through the workspace execution subsystem when authorized; it does not automatically go to your platform telemetry.

---

# 15. Customer-app telemetry is a completely separate trust domain

I would make this a hard boundary:

```text
VibeEasy platform logs
≠
customer application logs
```

Generated app does:

```ts
console.error("customer email is alice@example.com")
```

That must **not automatically enter your platform Sentry project**.

Likewise browser console errors may contain customer data.

Those belong to:

```text
app observability / agent debugging
```

with appropriate retention/access policy.

Your Sentry is:

```text
VibeEasy itself is broken
```

not:

```text
a generated React app threw TypeError
```

---

# 16. Provider adapters should normalize failures

GitHub might say:

```text
403 Resource not accessible by integration
```

Cloudflare might say something completely different.

The rest of VibeEasy shouldn't care.

Adapter:

```text
GitHub error
     ↓
SourceProvider adapter
     ↓
source.unavailable
```

Internal context:

```json
{
  "provider": "github",
  "provider_operation": "create_repository",
  "provider_status": 403,
  "provider_request_id": "..."
}
```

Public caller receives:

```json
{
  "code": "source.unavailable",
  "detail": "Source storage is temporarily unavailable."
}
```

This gives you provider independence without inventing big abstractions.

---

# 17. Durable operations need outcome fields

For important operations:

```text
workspace.ensure
checkpoint
deployment
cleanup
```

I'd standardize:

```text
outcome =
  succeeded
  failed
  cancelled
  unknown
```

**Unknown is a real outcome.**

For arbitrary command execution:

```text
timeout after command submission
```

does not necessarily mean:

```text
failed
```

It can mean:

```text
unknown
```

That's important enough to be a first-class concept throughout VibeEasy.

---

# 18. Example: deployment failure

Imagine a deployment fails.

### Durable DB

```text
deployment:
  id = dep_456
  status = failed
```

### Trace

```text
deployment
├── source.prepare       622ms
├── build               8.2s
├── resources.ensure     940ms
├── worker.upload        1.4s
└── healthcheck          ERROR
```

### Structured event

```json
{
  "level": "error",
  "event": "deployment.failed",

  "operation_id": "op_456",
  "deployment_id": "dep_456",
  "app_id": "app_123",

  "error_id": "err_789",
  "error_code": "deployment.healthcheck_failed",

  "release": "df9c28e"
}
```

### Sentry

Issue:

```text
deployment.healthcheck_failed
```

with full sanitized stack/cause.

### User

```text
Deployment failed during the health check.

Your previous production version is still live.

Error reference: err_789
```

### Agent

```text
code: deployment.healthcheck_failed
retry: safe
next_action: inspect deployment diagnostics before retrying
```

Same failure, four useful views, **one underlying error definition**.

---

# 19. I would organize the code roughly like this

```text
packages/
  protocol/
    src/
      errors/
        codes.ts
        schema.ts
        definitions.ts

  observability/
    src/
      logger.ts
      context.ts
      tracing.ts
      redaction.ts

apps/platform/src/
  errors/
    boundary.ts
    rest.ts
    mcp.ts
```

`protocol` owns:

```text
error codes
public shape
retry semantics
```

`observability` owns:

```text
logging
trace context
redaction
Sentry/OpenTelemetry
```

adapters own:

```text
REST representation
MCP representation
```

Business services just throw `VibeError`.

---

# 20. Tests I'd require

Before beta:

```text
✓ every ErrorCode has exactly one definition

✓ every error has retry semantics

✓ every public error maps to an HTTP status

✓ unknown exception → internal.unexpected

✓ internal cause never appears in REST response

✓ internal cause never appears in MCP response

✓ REST and MCP preserve the same code/retry semantics

✓ authorization/token/cookie fields are redacted

✓ source code/stdout aren't accidentally logged

✓ error is captured once, not once per layer

✓ operation_id survives async Workflow handoff

✓ retry gets new request/trace IDs but same operation ID

✓ execution.outcome_unknown remains distinct from failed

✓ Sentry ignores expected domain errors
```

And I'd add a lint rule:

```text
no console.*
```

for the platform except inside the actual observability implementation/bootstrap.

---

One final architectural decision: **don't use MCP's own logging facility as your observability system.** The current MCP specification has deprecated its protocol logging feature in favor of OpenTelemetry for structured observability. ([Model Context Protocol Blog][7]) That aligns perfectly with what we want anyway.

So the contract I'd put into VibeEasy now is:

> **Stable error codes. Explicit retry semantics. One capture boundary. Structured events. Spans for operations. Durable operation IDs. Safe-by-default telemetry. Provider details internal. Customer-app logs isolated.**

If we establish that before implementing the rest of the beta tasks, everything we add afterward—Sandbox, deployments, SDK capabilities, Browser Run, maintenance—will automatically fit into the same observability model.

[1]: https://opentelemetry.io/docs/specs/semconv/general/events/?utm_source=chatgpt.com "Semantic conventions for events | OpenTelemetry"
[2]: https://www.rfc-editor.org/info/rfc9457/?utm_source=chatgpt.com "RFC 9457: Problem Details for HTTP APIs | RFC Editor"
[3]: https://www.rfc-editor.org/rfc/rfc9457.html?utm_source=chatgpt.com "RFC 9457: Problem Details for HTTP APIs"
[4]: https://ts.sdk.modelcontextprotocol.io/server?utm_source=chatgpt.com "Server | MCP TypeScript SDK (v1)"
[5]: https://developers.cloudflare.com/workers/observability/logs/workers-logs/?utm_source=chatgpt.com "Workers Logs · Cloudflare Workers docs"
[6]: https://opentelemetry.io/docs/specs/semconv/general/recording-errors/?utm_source=chatgpt.com "Recording errors | OpenTelemetry"
[7]: https://blog.modelcontextprotocol.io/posts/2026-07-28-release-candidate/?utm_source=chatgpt.com "The 2026-07-28 MCP Specification Release Candidate | Model Context Protocol Blog"
