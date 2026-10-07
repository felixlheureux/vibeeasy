import { z } from "zod";

export const NOTE_TEXT_LIMIT = 500;
export const NOTES_LIST_LIMIT = 100;

export const CreateNoteInputSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1, "Write a note first.")
    .max(NOTE_TEXT_LIMIT, "Keep your note to 500 characters."),
});
export const NoteSchema = z.strictObject({
  id: z.number().int().positive().safe(),
  text: z.string().min(1).max(NOTE_TEXT_LIMIT),
});
export const NotesResponseSchema = z.strictObject({
  notes: z.array(NoteSchema).max(NOTES_LIST_LIMIT),
});
export const CreateNoteResponseSchema = z.strictObject({ note: NoteSchema });
export type CreateNoteInput = z.infer<typeof CreateNoteInputSchema>;
export type Note = z.infer<typeof NoteSchema>;
export type NotesResponse = z.infer<typeof NotesResponseSchema>;
export type CreateNoteResponse = z.infer<typeof CreateNoteResponseSchema>;
