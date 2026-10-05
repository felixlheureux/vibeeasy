# AGENT MUST NEVER DELETE THIS FILE

1. Previews should only be avalaible when an agent is actually working on a project, this means that form the dashboard you cannot open a a cold preview, the open preview will only be available when the agent is actively working on a project. We need to work on the UI and UX and affordance for this.

UI elements that show statuses should have a color scheme. This should not be an adhoc thing, we should define a color scheme for the different statuses and use it consistently across the UI. For example, green for active, yellow for pending, red for error, etc. We could abstract this into a component or something like that, or a hook, TBD.

We need better guidelines for agents either be through SKills or through a more structured onboarding process. This should include clear instructions on how to use the platform, best practices, and common pitfalls to avoid.

Users also need better instruction, we should have a prompt guide that provides clear instructions on how to use the platform, including how to create and manage projects, how to restart working, etc.

We need to rework provider MCP connection, for exemple chagopt changed how to add a custom MCP server this week.

We need to accelerate considerably the speed of a developement snadbox startup, and add better feedback to the user when the sandbox is starting up. This could include a progress bar, estimated time remaining, or other visual indicators of progress.
