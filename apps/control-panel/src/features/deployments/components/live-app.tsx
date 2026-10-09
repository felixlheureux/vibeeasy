import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { CopyIcon, RefreshCwIcon } from "lucide-react";
import { useState } from "react";
import { SectionHeader } from "@/components/shell/content";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { ReadError } from "@/features/projects/components/read-error";
import { useAccountScope } from "@/lib/query/scope";
import { productionQuery } from "../queries";

function LiveLink({ url }: { url: string }) {
  const [copy, setCopy] = useState<"idle" | "pending" | "copied" | "failed">(
    "idle",
  );
  return (
    <div className="min-w-0 space-y-4">
      <p className="text-sm [overflow-wrap:anywhere] select-text">{url}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          render={<a href={url} target="_blank" rel="noopener noreferrer" />}
        >
          Open live app
        </Button>
        <Button
          variant="outline"
          disabled={copy === "pending"}
          onClick={async () => {
            setCopy("pending");
            try {
              await navigator.clipboard.writeText(url);
              setCopy("copied");
            } catch {
              setCopy("failed");
            }
          }}
        >
          <CopyIcon aria-hidden="true" />
          Copy live link
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {copy === "copied"
          ? "Live link copied. Ready to share."
          : copy === "failed"
            ? "Could not copy. Select the live link above and copy it manually."
            : copy === "pending"
              ? "Copying live link…"
              : "This is your public app. You can share its link."}
      </p>
    </div>
  );
}

export function LiveApp({ projectId }: { projectId: string }) {
  const scope = useAccountScope();
  const result = useQuery(productionQuery(scope.accountScope, projectId));
  const data = !result.isError ? result.data : undefined;
  // Current is authoritative; desired/latest only explain an update, never establish Live.
  const update =
    data?.desired && data.desired.id !== data.current?.id
      ? data.desired
      : data?.latest;
  const next = update && update.id !== data?.current?.id ? update : null;
  const updating =
    next &&
    ["queued", "running", "reconciling", "cancel_requested"].includes(
      next.status,
    );
  return (
    <section aria-label="Live" className="min-w-0 space-y-5">
      <SectionHeader
        heading={
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold">Live</h3>
            {data?.current && <StatusBadge label="Public" tone="success" />}
          </div>
        }
        actions={
          <Button
            variant="ghost"
            disabled={result.isFetching}
            onClick={() => void result.refetch()}
          >
            <RefreshCwIcon aria-hidden="true" />
            Refresh live app
          </Button>
        }
      />
      {result.isPending && (
        <div role="status">
          <span className="sr-only">Loading live app…</span>
          <Skeleton aria-hidden="true" className="h-40 w-full" />
        </div>
      )}
      {result.isError && (
        <ReadError
          resource="Live app"
          error={result.error}
          retry={() => void result.refetch()}
        />
      )}
      {data &&
        (data.current ? (
          data.production_url ? (
            <LiveLink key={data.production_url} url={data.production_url} />
          ) : (
            <p>
              The live link is unavailable. Refresh or ask your assistant to
              inspect it.
            </p>
          )
        ) : (
          <div className="space-y-2 py-8">
            <h4 className="font-semibold">Not published yet</h4>
            <p className="text-sm text-muted-foreground">
              Your working app is private. When a release is ready, your live
              app will appear here.
            </p>
          </div>
        ))}
      {next && (updating || next.status === "failed") && (
        <aside aria-label="App update" className="space-y-3 border-t pt-4">
          <StatusBadge
            label={updating ? "Updating" : "Update failed"}
            tone={updating ? "information" : "danger"}
          />
          <p className="text-sm text-muted-foreground">
            {updating
              ? data?.current
                ? "Your live app stays available while the next version is being prepared."
                : "Your first live version is being prepared."
              : data?.current
                ? "The update failed. Your live app is unchanged."
                : "The release failed. Your working app remains private."}
          </p>
          <Button
            variant="outline"
            render={
              <Link
                to="/projects/$projectId/deployments/$deploymentId"
                params={{ projectId, deploymentId: next.id }}
              />
            }
          >
            View details in Deployments
          </Button>
        </aside>
      )}
      {result.isFetching && !result.isPending && (
        <p role="status" className="text-sm text-muted-foreground">
          Refreshing live app…
        </p>
      )}
    </section>
  );
}
