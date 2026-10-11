import { panelVariants, SectionHeader } from "@/components/shell/content";
import { useAccountScope } from "@/lib/query/scope";
import { useSelectedProject } from "./project-selection";
import { SourceDownload } from "./source-download";

export function ProjectCode() {
  const project = useSelectedProject();
  const scope = useAccountScope();
  return (
    <section
      aria-labelledby="source-code-heading"
      className={panelVariants({ className: "w-full max-w-2xl" })}
    >
      <SectionHeader
        heading={
          <h2 id="source-code-heading" className="text-lg font-semibold">
            Source code
          </h2>
        }
      >
        <p className="text-sm text-muted-foreground">
          Download your Project’s latest finalized checkpoint as a ZIP file.
          Unsaved Working changes are not included. Downloading does not save a
          checkpoint or release your app.
        </p>
      </SectionHeader>
      <div className="border-t pt-5">
        <SourceDownload
          key={`${scope.accountScope}:${project.id}`}
          project={project}
        />
      </div>
    </section>
  );
}
