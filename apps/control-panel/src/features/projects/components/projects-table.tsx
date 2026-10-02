import { Link } from "@tanstack/react-router";
import type { ProjectSummary } from "@vibeeasy/contracts";
import { format, isValid } from "date-fns";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function ProjectDate({ value }: { value: string }) {
  const date = new Date(value);
  if (!isValid(date)) return <span>Unavailable</span>;
  return <time dateTime={date.toISOString()}>{format(date, "PPp")}</time>;
}

export function ProjectsTable({
  projects,
}: {
  projects: readonly ProjectSummary[];
}) {
  return (
    <div className="overflow-hidden rounded-lg border">
      <Table
        containerProps={{
          role: "region",
          "aria-label": "Projects table",
          tabIndex: 0,
          "aria-description":
            "Scroll horizontally to see all Project columns on smaller screens.",
        }}
      >
        <TableCaption className="sr-only">
          Projects ordered by recent activity
        </TableCaption>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead scope="col">Project</TableHead>
            <TableHead scope="col">Lifecycle</TableHead>
            <TableHead scope="col">Last activity</TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              Created
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id} className="focus-within:bg-muted/50">
              <TableCell>
                <div className="min-w-0 w-56 max-w-sm sm:w-auto">
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    title={project.name}
                    className="block truncate rounded-sm py-1 font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {project.name}
                  </Link>
                  <span
                    className="block truncate text-sm text-muted-foreground"
                    title={project.slug}
                  >
                    {project.slug}
                  </span>
                </div>
              </TableCell>
              <TableCell>
                <Badge variant={project.archived_at ? "secondary" : "outline"}>
                  {project.archived_at ? "Archived" : "Active"}
                </Badge>
              </TableCell>
              <TableCell className="text-muted-foreground">
                <ProjectDate value={project.last_activity_at} />
              </TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">
                <ProjectDate value={project.created_at} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <p className="border-t px-3 py-2 text-xs text-muted-foreground sm:hidden">
        Scroll the table for lifecycle and activity.
      </p>
    </div>
  );
}
