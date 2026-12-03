# VibeEasy

I planned and designed VibeEasy, then used AI coding agents to help build it. I wanted to see what it would take for an agent to build, test, and ship a web application from a managed workspace. I'm keeping the code here as a portfolio demo of the platform and the way I developed it.

## What I built

Users bring their own AI assistant and connect it over Model Context Protocol (MCP). From there, the assistant can create a Project from a starter, edit its source, run tests, and use Playwright to check the app in a browser. The dashboard gives the Project owner a view of the source, workspace state, and release history. [Agent interface](docs/agent-interface.md) · [Control panel](apps/control-panel/)

The platform is a TypeScript monorepo. Hono serves the REST API, Better Auth handles user sessions, and PostgreSQL tracks Project ownership and release state. Cloudflare Sandboxes run development workloads, and R2 stores checkpoint source. A checkpoint queues a release from saved source. The release workflow builds and health-checks a candidate before activation, so a failed release leaves the previous version serving. A separate Worker routes live traffic to the active release. [Architecture](docs/architecture.md) · [Platform code](apps/platform/)

## How I used AI to develop it

I set the product direction and architecture, broke the work into scoped tasks, and wrote acceptance criteria before handing work to an agent. The repository has an engineering contract, domain docs that own specific decisions, and a queue that records prerequisites and human holds. That gave each agent run the same starting point and made it possible to pick up the work in a fresh session. [Engineering contract](AGENTS.md) · [Task template](tasks/TEMPLATE.md) · [Task queue](tasks/README.md)

I wanted evidence that changes worked. The workflow starts with focused checks while debugging, then runs the required checks against the completed change. PostgreSQL integration tests use a real database, and checks against hosted providers have their own acceptance criteria. The task records distinguish local verification, Git delivery, and deployment. [Debugging](docs/debugging.md) · [Testing](docs/testing.md) · [Task authoring](docs/task-authoring.md)

I applied the same thinking to the agents using VibeEasy. The server checks Project access before handing work to a sandbox. File edits require an exact match, command output is bounded, and an agent can inspect an existing execution before deciding whether to retry. Those rules live in the platform as well as in its instructions. [Source editing contract](docs/agent-interface.md#9-source-editing-contract)

## What came next

Running the development workflow on VibeEasy led me to build Outpost. It’s a self-hosted control panel for supervising Codex on my own Linux host. It brings the GitHub Issues queue, live run controls, validation, and Git delivery receipts into one place. [Outpost](https://github.com/felixlheureux/outpost)

## Explore the code

Start with the [documentation map](docs/README.md) for the design and implementation, or see [local development](docs/local-development.md) for setup and test commands. A full hosted setup uses Cloudflare and PostgreSQL infrastructure. The local verification suite runs without live SaaS credentials.
