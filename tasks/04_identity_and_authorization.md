# Task 04: Identity Resolution & Service-Level Authorization

**Target Milestone:** Checkpoint 1  
**Architecture References:** Sections 6, 7, 35  
**Prerequisites:** Task 02, Task 03  

---

## 1. Objective

Establish the core `identity.Actor` model, local development authentication (bearer token mapping with strict Origin validation), and service-level authorization boundaries that execute uniformly across HTTP endpoints, MCP tools, and background tasks.

---

## 2. Technical Requirements & Invariants

1. **Authentication vs Authorization:**
   - Authentication establishes identity (who is acting).
   - Authorization belongs in the application service layer, not solely in HTTP middleware.
   - MCP tools and background tasks invoke the same application service methods and must be subject to the exact same authorization rules as HTTP requests.
2. **Actor Model (`internal/platform/identity`):**
   - Three actor types: `ActorTypeHuman`, `ActorTypeAgent`, `ActorTypeSystem`.
   - Actor represents the user or agent, their active workspace context, and their workspace role.
3. **Local HTTP Authentication:**
   - The local HTTP API binds to `127.0.0.1`.
   - Requires `Authorization: Bearer <token>`.
   - In development, tokens map to preconfigured actors (`dev-admin-token` -> personal workspace admin, `dev-agent-token` -> coding agent).
   - Strict Origin header validation for any browser-originated requests to prevent cross-site request forgery or unauthorized local browser probes.
4. **Local MCP Authentication:**
   - Stdio MCP (`cmd/mcp`) runs directly as a child process of the agent. Identity is established at startup from environment configuration or flags, avoiding HTTP token friction for local agents.
5. **Cross-Tenant Isolation Invariant:**
   - An actor may only access and mutate resources belonging to their authorized workspace.
   - Accessing another workspace's resource returns `apperror.CodeNotFound` (to avoid leaking resource existence) or `apperror.CodeForbidden`.

---

## 3. Package Structure

```text
internal/
├── platform/
│   └── identity/
│       ├── actor.go
│       ├── context.go
│       └── dev_auth.go
└── workspaces/
    ├── service.go
    └── auth.go
```

---

## 4. Implementation Subtasks

- [x] **4.1 Implement Actor Model (`internal/platform/identity/actor.go`):**
  - Define:
    ```go
    type ActorType string

    const (
        ActorTypeHuman  ActorType = "human"
        ActorTypeAgent  ActorType = "agent"
        ActorTypeSystem ActorType = "system"
    )

    type Actor struct {
        ID          string    `json:"id"`           // usr_... or agt_... or sys_...
        Type        ActorType `json:"type"`
        WorkspaceID string    `json:"workspace_id"` // wsp_...
        Email       string    `json:"email,omitempty"`
        Role        string    `json:"role"`         // admin, member
    }

    func (a Actor) IsAdmin() bool { return a.Role == "admin" }
    func (a Actor) IsAgent() bool { return a.Type == ActorTypeAgent }
    ```
  - Context helpers: `WithActor(ctx, actor)`, `ActorFromContext(ctx) (Actor, error)`.

- [x] **4.2 Implement Development Token Resolver (`internal/platform/identity/dev_auth.go`):**
  - Map development bearer tokens defined in configuration to `Actor` instances.
  - Implement token validation returning typed `apperror.CodeUnauthorized` on invalid or missing tokens.

- [x] **4.3 Implement Browser Origin Validator:**
  - Check `Origin` header on incoming HTTP requests.
  - Match against configured allowed origins (e.g. `http://localhost:5173`, `http://127.0.0.1:5173`).
  - Reject untrusted origins with `403 Forbidden` / `apperror.CodeForbidden`.

- [x] **4.4 Implement Service-Level Authorization Helpers:**
  - Define interface / helper:
    ```go
    func AuthorizeWorkspaceAccess(ctx context.Context, actor identity.Actor, targetWorkspaceID string) error {
        if actor.Type == identity.ActorTypeSystem {
            return nil
        }
        if actor.WorkspaceID != targetWorkspaceID {
            return apperror.NotFound("workspace", targetWorkspaceID)
        }
        return nil
    }
    ```
  - Unit tests verifying permission checks and tenant isolation.

---

## 5. Verification & Acceptance Criteria

1. **Local Auth Tests:**
   - Valid Bearer token populates `Actor` in context.
   - Missing or invalid token returns `apperror.CodeUnauthorized`.
   - Untrusted `Origin` header returns `apperror.CodeForbidden`.
2. **Tenant Isolation:**
   - Attempting to access an app with `WorkspaceID: "wsp_b"` while acting as `Actor` with `WorkspaceID: "wsp_a"` is denied.
3. **Transport Independence:**
   - Service method call with unauthorized actor fails identically regardless of whether called from HTTP router or MCP tool invocation.
