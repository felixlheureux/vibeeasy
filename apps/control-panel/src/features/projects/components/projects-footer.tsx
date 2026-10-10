import { Button } from "@/components/ui/button";

type ProjectsFooterProps = {
  loadedCount: number;
  hasMore: boolean;
  fetching: boolean;
  nextPageFailed: boolean;
  onLoadMore: () => void;
};

export function ProjectsFooter(props: ProjectsFooterProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 sm:px-6">
      <p className="text-sm text-muted-foreground">
        {props.loadedCount} {props.loadedCount === 1 ? "Project" : "Projects"}{" "}
        loaded
      </p>
      {props.hasMore && (
        <Button
          variant="outline"
          className="min-h-11"
          type="button"
          disabled={props.fetching}
          onClick={props.onLoadMore}
        >
          {props.nextPageFailed ? "Retry loading more" : "Load more Projects"}
        </Button>
      )}
    </div>
  );
}
