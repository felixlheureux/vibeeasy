import { queryOptions } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { readCreationCatalog } from "./api";

export function creationCatalogQuery(scope: string) {
  return queryOptions({
    queryKey: queryKeys.projectCreation(scope),
    queryFn: ({ signal }) => readCreationCatalog(signal),
  });
}
