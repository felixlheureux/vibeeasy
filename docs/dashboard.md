# VibeEasy Human Dashboard Specification (Draft)

This document specifies the design philosophy, architectural contract, and functional requirements for the human dashboard in VibeEasy.

---

## 1. Product Framing & Actor Separation

**VibeEasy is an agent-first full-stack application platform. AI agents are the primary operational actors, while humans retain ownership, oversight, configuration, approvals, and control through a first-class dashboard.**

Agent-first does **not** mean "no human UI." It means agents operate the platform day-to-day, while humans have a dedicated control, governance, and observability surface.

```text
                    Human
                      │
          dashboard / approvals / oversight
                      │
                      ▼
                   VibeEasy
                      ▲
                      │
              MCP / API / Skill
                      │
                    Agent
```

### Actor Responsibility Matrix

| Dimension | Agent Responsibility | Human Responsibility |
|---|---|---|
| **Build & Deploy** | Modify code, run builds, create deployments | Review deployment history, trigger rollback if needed |
| **Operations** | Inspect operations, verify runtimes, auto-recover | Intervene, inspect failed runs, abort operations |
| **Diagnostics** | Query logs, search errors, diagnose faults | Inspect overall health, read audit trails |
| **Integrations** | Request integration binding in code/manifest | Connect Stripe account, authenticate OAuth, buy domains |
| **Security** | Reference secrets via environment bindings | Create secrets, rotate keys, revoke compromised credentials |
| **Governance** | Operate within workspace resource limits | Manage workspace membership, billing, approve high-risk actions |

---

## 2. Architecture & Single Source of Truth

The dashboard is a presentation layer over the platform, **never** an independent implementation of business logic.

```text
                    React Dashboard
                          │
                          ▼
                       REST API ───────────────┐
                                               │
                      MCP Adapter ─────────────┼── Application Services
                                               │
                      future CLI ──────────────┘
```

### Non-Negotiable Contract Rules
1. **Shared Application Services**: The dashboard calls the authoritative REST API (`/v1/*`), which invokes the exact same application services as MCP.
2. **Zero Duplicated Business Logic**: Features such as Stripe onboarding, secret rotation, deployment approvals, and domain configuration exist in one service method and are reused across all surfaces.
3. **Consistent Authorization & Idempotency**: Dashboard mutations respect the same tenant isolation, authorization rules, and idempotency guarantees as agent calls.

---

## 3. Dashboard Design Philosophy: Outcome-Oriented

The default dashboard view communicates in high-level product and business outcomes, not internal cloud provider plumbing.

### Outcome-Oriented (Default) vs Provider-Oriented (Anti-Pattern)

```text
// GOOD: Outcome-oriented human dashboard
BookingThing

● Online
Production: Healthy

Last Deployment
2 minutes ago · succeeded (rev_01k... "Add completed state to notes")

Database
Healthy · 12 tables · 4.2 MB

Email
Configured · hello@bookingthing.com

Payments
Connected · Stripe Live

Usage This Month
$3.82 / $50.00 limit

Recent Issues
None
```

```text
// BAD: Provider internals leaking to human users
Cloudflare Workers for Platforms Dispatch Namespace: ns_cf_8923471
D1 Database UUID: 489c72e1-789a-4123-b123-489123891238
SES Tenant Configuration Set: vbe-ses-prod-useast1-cfg
R2 Bucket: vbe-art-prod-001-c8912
SQS Queue URL: https://sqs.us-east-1.amazonaws.com/123456789/vbe-events
```

Provider details may be accessible in an explicit "Advanced / Diagnostics" panel, but they are never the primary language of the product.

---

## 4. Functional Capabilities Matrix

### A. Account & Workspace
- Sign in / authentication (single-sign-on, email magic link).
- Workspace creation and switcher.
- User management: invite members, assign roles (Owner, Admin, Member, Read-Only), revoke access.

### B. Applications & Environments
- Application directory: status, health indicators, last deployed time, active environment count.
- Environment views: `sandbox` vs `production` isolation.
- Active deployment indicators with direct links to live URLs.
- App management: archive, rename, delete (gated with confirmation).

### C. Source Code & Revision Browser
The dashboard surfaces the durable **Source Workspace**:
- **Tree & File Browser**: Inspect current project files (`src/`, `migrations/`, `package.json`).
- **Code Viewer**: Syntax-highlighted view of project source.
- **Revision History**: Chronological log of revisions (`rev_...`), commit messages, authors (`agt_claude`, `usr_felix`).
- **Diff Viewer**: Side-by-side or inline diff comparing revisions or tracking changes introduced in a deployment.
- **Source Export**: 1-click download of the project source bundle at any revision.

### D. Integrations
- **Stripe**: Connect account button, live/test mode status, webhook sync health.
- **Custom Domains**: Add domain, DNS verification status (CNAME/TXT guidance), SSL certificate provisioning status.
- **Email**: Sending domain configuration, verification status, sender reputation.
- **Source Sync**: Optional GitHub repository synchronization.

### E. Secrets & Credentials Management
- Create new secret: key name, environment targeting (`sandbox`, `production`, or both).
- **Write-Only Security**: Plaintext secret values are never re-displayed after submission.
- Replace / rotate secret: provides seamless zero-downtime updates to running environments.
- Revoke secret: immediately unbinds and removes credentials.
- Secret bindings overview: shows which applications and environments consume each secret without exposing the secret content.

### F. Billing, Quotas & Budgets
- Real-time spend tracking for the billing cycle.
- Per-application resource and cost breakdown.
- Budget limits: set monthly spend caps and automated notification thresholds.
- Invoice history and downloadable receipts.
- Payment method management.

### G. Observability & Auditing
- **Activity Feed**: Timeline of recent deployments, rollbacks, and configuration edits.
- **Durable Operations**: Status of long-running operations (`op_...`), step progression, error recovery status.
- **Structured Logs**: Searchable, filterable application and runtime logs with deployment correlation.
- **Audit Log**: Immutable audit trail of human and agent actions (who initiated what action, timestamp, outcome).

### H. Human Approvals & Safety Gates
Configurable governance checkpoints where an agent cannot proceed without explicit human approval:
- Production deployments (optional manual gate).
- Integration connections (e.g. initiating live Stripe onboarding).
- Paid resource allocation or custom domain purchases.
- Destructive operations (app deletion, database resets).
