import * as z from "zod";
import { ProjectIdSchema } from "./projects.js";

export const BrowserOpenInputSchema = z
  .object({ project_id: ProjectIdSchema })
  .strict();
export const BrowserCloseInputSchema = BrowserOpenInputSchema;
export const BrowserOpenResultSchema = z
  .object({ status: z.literal("open") })
  .strict();
export const BrowserCloseResultSchema = z
  .object({ status: z.literal("closed") })
  .strict();
