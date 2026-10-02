import { acceptOAuthHost } from "./mcp-oauth-host.js";

const controller = new AbortController();
const interrupt = () => controller.abort();
process.once("SIGINT", interrupt);
process.once("SIGTERM", interrupt);
try {
  await acceptOAuthHost(controller.signal, (message) => console.log(message));
} catch (error) {
  // Owning helpers emit only fixed safe errors, never provider output or schema details.
  console.error(
    error instanceof Error ? error.message : "Inspector acceptance failed",
  );
  process.exitCode = controller.signal.aborted ? 130 : 1;
} finally {
  process.removeListener("SIGINT", interrupt);
  process.removeListener("SIGTERM", interrupt);
}
