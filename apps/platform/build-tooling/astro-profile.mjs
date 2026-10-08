import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { validateAstroConfig } from "./runner.mjs";

/** Configuration is customer code, executed only in the unprivileged build process. */
// Astro's CLI loads this immutable wrapper, never a caller-supplied command.
const { default: config } = await import(
  pathToFileURL(resolve("astro.config.mjs")).href
);
export default validateAstroConfig(config);
