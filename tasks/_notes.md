# AGENT MUST NEVER DELETE THIS FILE

We need better guidelines for agents either be through SKills or through a more structured onboarding process. This should include clear instructions on how to use the platform, best practices, and common pitfalls to avoid.

We need to work on the starter template, the template should have the required LIBS, UI library, easy color scheme, maybe an AGENTS.md very lgihtweight on developement guidfelines, and a README.md with clear instructions on how to use the template.

Users also need better instruction, we should have a prompt guide that provides clear instructions on how to use the platform, including how to create and manage projects, how to restart working, etc.

We need to rework provider MCP connection, for exemple chagopt changed how to add a custom MCP server this week.

We need to accelerate considerably the speed of a developement snadbox startup, and add better feedback to the user when the sandbox is starting up. This could include a progress bar, estimated time remaining, or other visual indicators of progress.

A project prod deplymewnts should be automatics, so we need to define when they happen, probably every checkpoint, it maybe be a good time to introduce a l;ightweight queue system to manage deployments, this queue will be useful when we need to delete projects, and other long running taks, we need to research best pratices, probably have a flow with steps and a status for each step, and a way to retry failed steps. that said we need to prefer xcloudflare primitives and cloudflare way before introducing more complexity, so this need research and a good design.

slug creation for projects shuold replace accents for actual letter and not replace it with a dash, this will make it easier to read and understand the slug.
what happens now : Calculateur Finances Québec : calculateur-finances-qu-bec, there are probably libs to do this better then ui, maybe sulgify or slugify2, we need to research and implement a better solution, also probably slugs should be unique and used in the URL and preview instead of the id. so we also need a slug generator for projects, and a way to check if the slug is unique, and if not, add a suffix to make it unique.

We need a discussions on UI UX of the dashboard, not sure im a fan of a side bar navigation, maybe a top navigation bar with a dropdown for the different sections of the dashboard would be better, we need to research best practices. the ui also needs more basic things, like profile settings, security settings.
 