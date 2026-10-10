import { Link } from "@tanstack/react-router";
import type { ProjectSummary } from "@vibeeasy/contracts";
import { format, isValid } from "date-fns";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { projectLifecycleStates } from "../status";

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
    <div className="min-w-0">
      <Table
        className="table-fixed md:min-w-[40rem]"
        containerProps={{
          role: "region",
          "aria-label": "Projects table",
          tabIndex: 0,
          "aria-description":
            "Project names and dates wrap. Scroll horizontally if columns extend beyond this region.",
        }}
      >
        <TableCaption className="sr-only">
          Projects ordered by recent activity
        </TableCaption>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead scope="col" className="px-4 sm:px-6 md:w-2/5">
              Project
            </TableHead>
            <TableHead scope="col" className="w-24 md:w-auto">
              Lifecycle
            </TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              Last activity
            </TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              Created
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {projects.map((project) => (
            <TableRow key={project.id} className="focus-within:bg-muted/50">
              <TableCell className="px-4 py-3 align-top whitespace-normal sm:px-6">
                <div className="min-w-0 space-y-1">
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: project.id }}
                    className="block min-h-11 content-center rounded-sm py-1 [overflow-wrap:anywhere] font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {project.name}
                  </Link>
                  <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    {project.slug}
                  </p>
                </div>
                <dl className="mt-3 space-y-2 text-xs text-muted-foreground md:hidden">
                  <div>
                    <dt className="font-medium">Last activity</dt>
                    <dd>
                      <ProjectDate value={project.last_activity_at} />
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium">Created</dt>
                    <dd>
                      <ProjectDate value={project.created_at} />
                    </dd>
                  </div>
                </dl>
              </TableCell>
              <TableCell className="py-4 align-top">
                <StatusBadge
                  {...projectLifecycleStates[
                    project.archived_at ? "archived" : "active"
                  ]}
                />
              </TableCell>
              <TableCell className="hidden py-4 align-top whitespace-normal text-muted-foreground md:table-cell">
                <ProjectDate value={project.last_activity_at} />
              </TableCell>
              <TableCell className="hidden py-4 pr-4 align-top whitespace-normal text-muted-foreground sm:pr-6 md:table-cell">
                <ProjectDate value={project.created_at} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
