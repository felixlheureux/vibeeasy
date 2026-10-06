# AGENT MUST NEVER DELETE THIS FILE

We need better guidelines for agents either be through SKills or through a more structured onboarding process. This should include clear instructions on how to use the platform, best practices, and common pitfalls to avoid.

We need to work on the starter template, the template should have the required LIBS, UI library, easy color scheme, maybe an AGENTS.md very lgihtweight on developement guidfelines, and a README.md with clear instructions on how to use the template.

Users also need better instruction, we should have a prompt guide that provides clear instructions on how to use the platform, including how to create and manage projects, how to restart working, etc.

We need to rework provider MCP connection, for exemple chagopt changed how to add a custom MCP server this week.

We need a discussions on UI UX of the dashboard, not sure im a fan of a side bar navigation, theres just 2 buttons, maybe a top navigation bar with a dropdown for the different sections of the dashboard would be better, we need to research best practices. the ui also needs more basic things, like profile settings, security settings. Better UI UX, for non technical people, discoverability, affordance, and feedback are key. We need to make sure that the platform is easy to use and understand for non-technical users. This includes clear instructions, intuitive navigation, and helpful feedback when actions are taken. I want the dash to be modern and clean, things shouldnt be too big. I like cloudflare design system.

We need to keep track of which llm had MCP connection and be able to manage that in the dashboard.

add auth plumbing in the app starter, base logo and favicon. base code template and design.

add a website starter. probably a static site using react, nextjs, or astro. the starter should include a basic landing page, about page, contact page, and a blog section. it should also have a responsive design and be optimized for SEO. and a simple backend for form submissions and email notifications. the dash will eventually able to show form submissions.

consider VibeEasy SDK as a standalone product, for sure emails, maybe jobs, maybe payments, maybe notifications.

add cron job starter.

Add logo and favicon input in the dashboard.

Stream in live MCP commands

Embbed preview inside the dashboard instead of opening a new tab. THis is one option, we need to figure out best UX for preview, also the review is openable before hmr available and give a unavailable message at top right, but no automati reload is possible. Since vibe easy is for non tehnical people having a "preview" could be quite confusing for a user, because its basically the working app, so a user will no know the difference between prod and preview and potentially shqare a preview link that not active, so we need to abstract that away. More affordance while the preview is starting not just a generic compoenntn with text.

Agent upload image MCP.
