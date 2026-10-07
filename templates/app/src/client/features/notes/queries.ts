import { queryOptions } from "@tanstack/react-query";
import { listNotes } from "./api";

export const notesQueryOptions = (userId: string) =>
  queryOptions({
    queryKey: ["notes", userId],
    queryFn: ({ signal }) => listNotes(signal),
  });
