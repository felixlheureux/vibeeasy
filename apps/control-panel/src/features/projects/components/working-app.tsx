import { Link } from "@tanstack/react-router";
import { SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { PreviewOpen } from "./preview-open";

export function WorkingApp({
  projectId,
  fullSize = false,
}: {
  projectId: string;
  fullSize?: boolean;
}) {
  return (
    <section className="min-w-0 space-y-5" aria-label="Working">
      <SectionHeader
        heading={
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">Working</h3>
            <StatusBadge label="Private" tone="neutral" />
          </div>
        }
      />
      <p className="text-sm text-muted-foreground">
        Changes appear here while your assistant works.
      </p>
      <PreviewOpen projectId={projectId}>
        <Button
          variant="ghost"
          render={
            fullSize ? (
              <Link
                to="/projects/$projectId"
                params={{ projectId }}
                search={{ app: "working" }}
              />
            ) : (
              <Link to="/projects/$projectId/app" params={{ projectId }} />
            )
          }
        >
          {fullSize ? "Back to your app" : "Open full size"}
        </Button>
      </PreviewOpen>
    </section>
  );
}
