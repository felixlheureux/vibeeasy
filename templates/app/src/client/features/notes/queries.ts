import { queryOptions } from "@tanstack/react-query";
import { listNotes } from "./api";

export const notesQueryOptions = queryOptions({
  queryKey: ["notes"],
  queryFn: ({ signal }) => listNotes(signal),
});
