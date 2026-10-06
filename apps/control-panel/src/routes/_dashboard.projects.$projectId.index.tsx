import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { LiveApp } from "@/features/deployments/components/live-app";
import { WorkingApp } from "@/features/projects/components/working-app";
import { useAccountScope } from "@/lib/query/scope";

const searchSchema = z.object({
  app: z.enum(["working", "live"]).optional().catch(undefined),
});

export const Route = createFileRoute("/_dashboard/projects/$projectId/")({
  validateSearch: (search) => searchSchema.parse(search),
  component: function Overview() {
    const { projectId } = Route.useParams();
    const { app = "working" } = Route.useSearch();
    const scope = useAccountScope();
    return (
      <section aria-label="Your app" className="min-w-0 space-y-6">
        <h2 className="text-xl font-semibold">Your app</h2>
        <nav aria-label="App versions" className="flex flex-wrap gap-2">
          {(["working", "live"] as const).map((version) => (
            <Button
              key={version}
              className="aria-[current=page]:underline aria-[current=page]:underline-offset-4 aria-[current=page]:font-semibold"
              variant={app === version ? "secondary" : "ghost"}
              render={
                <Link
                  to="/projects/$projectId"
                  params={{ projectId }}
                  search={{ app: version }}
                  aria-current={app === version ? "page" : undefined}
                />
              }
            >
              {version === "working" ? "Working · Private" : "Live · Public"}
            </Button>
          ))}
        </nav>
        {app === "working" ? (
          <WorkingApp
            key={`${scope.accountScope}:${projectId}`}
            projectId={projectId}
          />
        ) : (
          <LiveApp
            key={`${scope.accountScope}:${projectId}`}
            projectId={projectId}
          />
        )}
      </section>
    );
  },
});
