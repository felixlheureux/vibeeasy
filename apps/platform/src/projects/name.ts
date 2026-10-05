import slugify from "@sindresorhus/slugify";
import { ProjectNameSchema } from "@vibeeasy/contracts";
import { VibeEasyError } from "../errors.js";

/** Server-owned display normalization and workspace naming namespace. */
export function normalizeProjectName(value: string): {
  name: string;
  slug: string;
} {
  const parsed = ProjectNameSchema.safeParse(value.trim().normalize("NFC"));
  if (!parsed.success) throw new VibeEasyError("request.validation_failed");
  const name = parsed.data;
  // Capitalization must not introduce a different naming namespace.
  const slug = slugify(name, { decamelize: false });
  if (slug.length < 2) throw new VibeEasyError("request.validation_failed");
  return { name, slug };
}
