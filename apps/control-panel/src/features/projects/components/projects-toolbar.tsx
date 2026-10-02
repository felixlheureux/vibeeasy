import { RefreshCwIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type ProjectsToolbarProps = {
  query: string;
  archived: boolean;
  refreshing: boolean;
  onSearch: (value: string) => void;
  onArchivedChange: (value: boolean) => void;
  onRefresh: () => void;
};

export function ProjectsToolbar(props: ProjectsToolbarProps) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1 sm:max-w-md">
        <Field>
          <FieldLabel htmlFor="project-search">Search Projects</FieldLabel>
          <div className="relative">
            <Input
              className="h-9 pr-10"
              id="project-search"
              type="search"
              placeholder="Search by name or slug"
              value={props.query}
              onChange={(event) => props.onSearch(event.target.value)}
            />
            {props.query.trim() && (
              <Button
                variant="ghost"
                size="icon-sm"
                type="button"
                className="absolute top-0.5 right-0.5"
                aria-label="Clear search"
                onClick={() => props.onSearch("")}
              >
                <XIcon aria-hidden="true" />
              </Button>
            )}
          </div>
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:ml-auto">
        <Button
          variant={props.archived ? "secondary" : "outline"}
          type="button"
          aria-pressed={props.archived}
          onClick={() => props.onArchivedChange(!props.archived)}
        >
          Include archived
        </Button>
        <Button
          variant="ghost"
          type="button"
          aria-label="Refresh Projects"
          disabled={props.refreshing}
          onClick={props.onRefresh}
        >
          <RefreshCwIcon aria-hidden="true" />
          {props.refreshing ? "Refreshing…" : "Refresh Projects"}
        </Button>
      </div>
    </div>
  );
}
