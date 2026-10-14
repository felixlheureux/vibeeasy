/** Old viewer fixture coordinates only; Task 512 removes these mixed suites.
 * No product routing/parser or supported navigation API uses this helper.
 */
export function fixturePreviewHost(projectId: string, base: string, prefix = "project-"): string {
  return `${prefix}${projectId.slice(4)}.${base}`;
}
