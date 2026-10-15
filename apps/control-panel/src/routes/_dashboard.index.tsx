import { createFileRoute } from "@tanstack/react-router";
import { SearchProjectsInputSchema } from "@vibeeasy/contracts";
import { z } from "zod";
import { DashboardPageError } from "@/app/dashboard-page-error";
import { ProjectsPage } from "@/features/projects/components/projects-page";

const searchSchema = z.object({
  q: z
    .string()
    .refine(
      (value) =>
        !value.trim() ||
        SearchProjectsInputSchema.shape.query.safeParse(value).success,
    )
    .optional(),
});

export const Route = createFileRoute("/_dashboard/")({
  validateSearch: (search) => {
    if ("archived" in search)
      throw new Error("Project archive filtering is unavailable");
    return searchSchema.parse(search);
  },
  errorComponent: DashboardPageError,
  component: function Home() {
    const { q = "" } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ProjectsPage
        query={q}
        onSearch={(value) =>
          void navigate({
            search: () => ({ q: value }),
            replace: true,
          })
        }
      />
    );
  },
});
