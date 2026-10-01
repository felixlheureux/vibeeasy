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
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-full md:max-w-sm">
        <Field>
          <FieldLabel htmlFor="project-search">Search Projects</FieldLabel>
          <Input
            id="project-search"
            type="search"
            placeholder="Search by name or slug"
            value={props.query}
            onChange={(event) => props.onSearch(event.target.value)}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:ml-auto">
        {props.query.trim() && (
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => props.onSearch("")}
          >
            Clear search
          </Button>
        )}
        <Button
          variant={props.archived ? "secondary" : "outline"}
          size="sm"
          type="button"
          aria-pressed={props.archived}
          onClick={() => props.onArchivedChange(!props.archived)}
        >
          Include archived
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={props.refreshing}
          onClick={props.onRefresh}
        >
          Refresh Projects
        </Button>
      </div>
    </div>
  );
}
