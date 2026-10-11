import { queryOptions } from "@tanstack/react-query";
import type { ProjectCreationCatalog } from "@vibeeasy/contracts";
import { queryKeys } from "@/lib/query/keys";
import { readCreationCatalog } from "./api";

export function creationCatalogQuery(scope: string) {
  return queryOptions({
    queryKey: queryKeys.projectCreation(scope),
    select: (catalog: ProjectCreationCatalog) => ({
      ...catalog,
      templates: catalog.templates.filter(
        (entry) => entry.availability?.available !== false,
      ),
    }),
    queryFn: ({ signal }) => readCreationCatalog(signal),
  });
}
