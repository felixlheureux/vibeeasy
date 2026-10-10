# AGENT MUST NEVER DELETE THIS FILE

We need to rework provider MCP connection, for example chagpt changed how to add a custom MCP server this week.

We need to keep track of which llm had MCP connection and be able to manage that in the dashboard.

Website starter submission forms data in the dashboard.

consider VibeEasy SDK as a standalone product, for sure emails, maybe jobs, maybe payments, maybe notifications.

file upload for apps, website, etc. this could be in the SDK.

add cron job starter.

Add logo and favicon input in the dashboard.

In app secrets for external services.

## Before BETA?

Agent upload image MCP.

The preview button for open full size is ambiguous since its clickable when the preview is not available. It should be disabled when the preview is not available. And its not clear what it does. is it really necessary?

Download source code button in the dashboard.

We need better guidelines for agents either be through SKills or through a more structured onboarding process. This should include clear instructions on how to use the platform, best practices, and common pitfalls to avoid.

CHange Icon and Favicon to new V logo, we need to create favicon with minimal padding in the image without distortion. Remove the current V from the brand logo used in the dashboard we only keep the text logo, rework de CSS.

Preview should be available as soon as the dev sandox is ready.

Project description should be in hte prompt on the project page.

## Prioritized test-performance follow-up — 2026-10-08

The human explicitly requested performance remediation without coverage reduction.
[Task 323](323-test-performance-without-coverage-loss-plan.md) is the authoritative
parent/ordered index for Tasks 324–337. Preserve already-running work, then start
[Task 324](324-test-performance-baseline-and-proof-inventory.md) before additional
feature tasks. This priority takes precedence over older next-feature pointers;
the product queue and historical evidence remain unchanged. Each child is one
scoped implementation or evidence unit; do not execute the parent as an epic.

No tests have been removed by this planning change. The full gate, fresh acceptance,
trust-boundary proofs and coverage policies remain intact. Resume the existing
product queue after this workstream; this request does not approve unrelated product changes.

Change logo icon and favicon for the new V.
