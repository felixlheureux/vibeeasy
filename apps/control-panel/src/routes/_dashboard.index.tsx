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
  archived: z.boolean().optional(),
});

export const Route = createFileRoute("/_dashboard/")({
  validateSearch: (search) => searchSchema.parse(search),
  errorComponent: DashboardPageError,
  component: function Home() {
    const { q = "", archived = true } = Route.useSearch();
    const navigate = Route.useNavigate();
    return (
      <ProjectsPage
        query={q}
        archived={archived}
        onSearch={(value) =>
          void navigate({
            search: (previous) => ({ ...previous, q: value, archived }),
            replace: true,
          })
        }
        onArchivedChange={(value) =>
          void navigate({
            search: (previous) => ({ ...previous, q, archived: value }),
          })
        }
      />
    );
  },
});
