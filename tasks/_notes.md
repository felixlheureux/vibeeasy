apps.create is now working! The 409 Conflict check for freshly created empty repositories allows it to poll until GitHub initializes the git database, and the repo + vibeeasy/dev branch were created successfully.

Now I understand the full error chain. The error is caught and normalized, but the real error is only logged to the Worker console via telemetry.capture(error). Since we can't easily tail the logs, let me try a different approach — make a direct REST call to the workspace.ensure endpoint to get more diagnostic info:

Understood: every external test artifact must be removed—managed app repository, live Sandbox compute, browser/MCP sessions, and the short-lived privileged destroy helper. Database fixture rows may remain if cleanup is unnecessary, though the existing best-effort DB cleanup can stay.
I’m replacing passive idle waiting with a provider-only ephemeral destroy Worker that is created once per run, calls Sandbox.destroy() for exact app names, and is deleted in afterAll even after a product assertion fails. I’ll also remove the abandoned debug files.
