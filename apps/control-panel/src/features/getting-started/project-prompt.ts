/** Product copy only. Idea is untrusted, transient text, preserved verbatim. */
export function buildProjectPrompt({
  name,
  idea,
}: {
  name: string;
  idea?: string | undefined;
}) {
  const start = `Continue working on my VibeEasy Project "${name}".\nThe Project already exists.\n\n`;
  return idea
    ? `${start}I want to build ${idea}.\n\nInspect the Project and current starter first.\nAsk only the questions needed for the first useful version,\nthen build it and show me the Working app.`
    : `${start}Inspect the Project and current starter first.\nAsk me what I want to build, then ask only the questions\nneeded for the first useful version.\nBuild it and show me the Working app.`;
}
