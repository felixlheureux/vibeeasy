import {
  type CreateNoteInput,
  CreateNoteInputSchema,
  CreateNoteResponseSchema,
  NotesResponseSchema,
} from "../../../shared/contracts/notes";
import { apiRequest } from "../../lib/api/client";

export function listNotes(signal?: AbortSignal) {
  return apiRequest("/api/notes", NotesResponseSchema, { signal });
}
export function createNote(input: CreateNoteInput) {
  return apiRequest("/api/notes", CreateNoteResponseSchema, {
    method: "POST",
    body: CreateNoteInputSchema.parse(input),
  });
}
