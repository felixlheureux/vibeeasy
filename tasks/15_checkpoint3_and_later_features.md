# Task 15: Checkpoint 3 Deployment Confidence & Later Platform Roadmap

**Target Milestone:** Checkpoint 3 & Later Additions  
**Architecture References:** Sections 19, 21, 72 (Checkpoint 3), 73  
**Prerequisites:** Task 08, Task 09, Task 10, Task 14  

---

## 1. Objective

Specify the advanced production deployment features for Checkpoint 3 (candidate deployment identity, pre-activation health probing, zero-exposure route activation, instant rollback, migration backward-compatibility gates, and artifact garbage collection) as well as the roadmap for subsequent cloud platform expansions (Cloudflare Queues for customer jobs, AWS-hosted control plane, Better Auth/Cognito, Stripe Connect, and custom domains).

---

## 2. Checkpoint 3: Deployment Confidence

### 2.1 Candidate Deployment Lifecycle
In Checkpoint 1, user Worker deployments update the live endpoint immediately (post-exposure probe). In Checkpoint 3, zero-exposure deployments are introduced:
```text
POST /v1/environments/:id/deploy
      ↓
Create Candidate Deployment (dep_candidate)
      ↓
Deploy Worker to private candidate route
      ↓
Pre-activation Health Probe (probe private candidate route)
      ├── If Fails: Mark dep_candidate failed, live traffic unaffected!
      └── If Passes:
            ↓
      Route Activation (switch public dispatcher route to dep_candidate)
            ↓
      Retain Previous Deployment (dep_previous remains intact for rollback)
            ↓
      Mark dep_candidate = active, dep_previous = retained
```

### 2.2 Instantaneous Rollback
1. Endpoint: `POST /v1/environments/:id/rollback`.
2. Action: Switch dispatcher route back to the most recent `retained` deployment.
3. Zero Rebuild: Rollback switches routing pointers without re-running builds or mutating source archives.
4. Database Invariant: Database schema is NOT automatically rolled back; application code must remain backward-compatible with applied migrations.

### 2.3 Artifact & Deployment Garbage Collection
1. Scheduled task in `cmd/worker` scanning deployments and artifacts.
2. Retention policy: Keep current active deployment + last 5 retained deployments.
3. Delete obsolete files from artifact storage (`.data/artifacts/<sha256>`).

---

## 3. Subsequent Platform Expansions (Roadmap)

### 3.1 Customer Background Jobs (Section 19)
- Customer applications use **Cloudflare Queues**, completely isolated from VibeEasy's internal control-plane queues.
- VibeEasy provisions Cloudflare Queues during app deployment and attaches queue consumer bindings in the user Worker.

### 3.2 Production AWS Control Plane (Section 73)
- Host VibeEasy control-plane processes (`api`, `worker`) in AWS (ECS Fargate or App Runner).
- PostgreSQL: AWS Aurora Serverless v2 PostgreSQL.
- Queue: AWS SQS with dead-letter queue (DLQ) and CloudWatch alarms.
- Storage: AWS S3 with KMS encryption for immutable artifacts.

### 3.3 Production Identity & Authentication (Section 7, 73)
- Replace local development token resolver with Better Auth or AWS Cognito.
- Application services continue receiving `identity.Actor`, ensuring zero domain code changes when switching identity providers.

### 3.4 Payments, Domains & Email (Section 73)
- **Stripe Connect:** Managed payment accounts for customer apps.
- **Custom Domains:** Cloudflare for SaaS custom hostnames with automated SSL issuance.
- **Email:** Inbound email capture and outbound delivery via Amazon SES.

---

## 4. Implementation Subtasks (Checkpoint 3)

- [ ] **15.1 Implement Candidate Deployment & Probing:**
  - Update `deployments` schema with statuses: `candidate`, `active`, `retained`, `failed`.
  - Configure WfP routing dispatch to route preview traffic to candidate versions.
  - Implement pre-activation probe verifying candidate endpoint prior to public traffic switch.

- [ ] **15.2 Implement Routing Activation & Rollback Engine:**
  - Implement `Rollback(ctx, actor, environmentID)` in `deployments.Service`.
  - Update route pointer to previous retained deployment ID atomically.

- [ ] **15.3 Implement Migration Backward-Compatibility Validator:**
  - Analyze Drizzle migration AST or SQL statements.
  - Block destructive operations (`DROP COLUMN`, `RENAME COLUMN`, `DROP TABLE`) without explicit safety overrides.

- [ ] **15.4 Implement Artifact Garbage Collector:**
  - Scheduled background task purging unreferenced artifacts older than retention threshold.

---

## 5. Verification & Acceptance Criteria

1. **Zero-Exposure Failed Deployment Test:**
   - Candidate deployment with a deliberate startup bug is rejected by pre-activation probe.
   - Public live URL continues serving the prior deployment without a single dropped request.
2. **Instantaneous Rollback Test:**
   - Deploy version 2 -> successfully activated.
   - Call rollback -> version 1 is immediately reactivated and serving traffic within 500ms.
3. **Customer Job Isolation:**
   - Verify customer application Cloudflare Queue events cannot access or interfere with VibeEasy internal SQS/dev queues.
