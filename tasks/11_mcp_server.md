# Task 11: Agent-Facing MCP Server & Tool Adapters

**Target Milestone:** Checkpoints 1 & 2  
**Architecture References:** Sections 4, 37, 68  
**Prerequisites:** Task 04, Task 05, Task 07, Task 09, Task 10  

---

## 1. Objective

Implement the local stdio Model Context Protocol (MCP) server in `cmd/mcp` using the official `modelcontextprotocol/go-sdk`, expose agent-facing tools (`apps.*`, `artifacts.*`, `sandbox.*`, `operations.get`, `logs.search`), enforce mandatory `idempotency_key` on mutating tools, and map application service errors into structured MCP responses.

---

## 2. Technical Requirements & Invariants

### 2.1 Stdio Transport & Architecture
1. **Zero Domain Duplication:** The MCP server is strictly a transport adapter. It invokes the exact same application services (`apps.Service`, `artifacts.Service`, `deployments.Service`, `operations.Service`) as the HTTP API.
2. **Local Stdio First:** The coding agent launches `cmd/mcp` directly via standard I/O (stdin/stdout). No local HTTP ports or tokens are required for local agent interaction.
3. **Actor Resolution:** In stdio mode, the server initializes with the local development agent identity (`identity.ActorTypeAgent`, personal workspace).

### 2.2 Mandatory Mutation Idempotency
1. Every mutating tool (`sandbox.deploy`, `sandbox.reset`, `apps.create`, `artifacts.finalize`) MUST require an explicit `idempotency_key` string argument from the agent.
2. Replay calls return the same operation without executing duplicate cloud work.
3. Asynchronous mutations return immediately with an `operation` object (`op_...`), never blocking the agent turn on workflow completion.

### 2.3 Tool Registry Specification
| Tool Name | Type | Arguments | Description |
|---|---|---|---|
| `apps.create` | Mutation | `name: string`, `slug?: string`, `idempotency_key: string` | Create a new application |
| `apps.inspect` | Query | `app_id: string` | Get app configuration and environments |
| `apps.health` | Query | `app_id: string`, `environment_id: string` | Check current health probe status |
| `artifacts.upload` | Mutation | `app_id: string`, `archive_base64: string`, `idempotency_key: string` | Upload and validate artifact bundle |
| `sandbox.deploy` | Mutation | `environment_id: string`, `artifact_id: string`, `idempotency_key: string` | Trigger asynchronous sandbox deployment |
| `sandbox.reset` | Mutation | `environment_id: string`, `idempotency_key: string` | Reset sandbox database and bindings |
| `operations.get` | Query | `operation_id: string` | Inspect phase, status, error, and steps |
| `logs.search` | Query | `app_id: string`, `environment_id: string`, `query?: string`, `level?: string`, `limit?: int` | Search runtime execution logs |

---

## 3. Package Structure

```text
internal/
└── mcp/
    ├── server.go
    ├── tools_apps.go
    ├── tools_artifacts.go
    ├── tools_deploy.go
    ├── tools_operations.go
    ├── tools_logs.go
    ├── errors.go
    └── server_test.go
cmd/
└── mcp/
    └── main.go
```

---

## 4. Implementation Subtasks

- [x] **11.1 Initialize Official MCP Go SDK (`internal/mcp/server.go`):**
  - Integrate `github.com/modelcontextprotocol/go-sdk`.
  - Configure stdio transport.
  - Wire application services into MCP server dependencies.

- [x] **11.2 Implement Structured MCP Error Mapper (`internal/mcp/errors.go`):**
  - Translate `*apperror.Error` into JSON tool error response containing:
    `code`, `message`, `retryable`, `details`, and `next_actions`.

- [x] **11.3 Implement App Tools (`tools_apps.go`):**
  - Implement `apps.create` and `apps.inspect`.
  - Validate input arguments and delegate to `apps.Service`.

- [x] **11.4 Implement Artifact Tools (`tools_artifacts.go`):**
  - Implement `artifacts.upload` decoding base64 bundle or pointing to local artifact file path.
  - Delegate to `artifacts.Service.Upload`.

- [x] **11.5 Implement Deployment Tools (`tools_deploy.go`):**
  - Implement `sandbox.deploy` enforcing `idempotency_key`.
  - Invoke `deployments.Service.DeploySandbox`.
  - Return accepted `operation_id` (`op_...`) and `deployment_id` (`dep_...`).

- [x] **11.6 Implement Operations & Log Tools (`tools_operations.go`, `tools_logs.go`):**
  - Implement `operations.get` returning current phase and step breakdown.
  - Implement `logs.search` querying Cloudflare observability API.

---

## 5. Verification & Acceptance Criteria

1. **Stdio Protocol Compliance:**
   - Launch `cmd/mcp` and send standard MCP `initialize` and `tools/list` JSON-RPC messages over stdin; receive valid tool definitions over stdout.
2. **Shared Service Logic:**
   - Creating an app via `apps.create` tool reflects immediately in `GET /v1/apps` REST API response.
3. **Idempotency Enforcement:**
   - Calling `sandbox.deploy` without `idempotency_key` returns a tool validation error.
   - Calling `sandbox.deploy` twice with the same `idempotency_key` returns the identical `op_...` identifier.
4. **Structured Tool Errors:**
   - Calling `operations.get` with missing ID returns structured MCP error with `code: "OPERATION_NOT_FOUND"`.
