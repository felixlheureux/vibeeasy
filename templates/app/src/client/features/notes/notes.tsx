import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api/client";
import {
  CreateNoteInputSchema,
  NOTE_TEXT_LIMIT,
  NOTES_LIST_LIMIT,
} from "../../../shared/contracts/notes";
import { createNote } from "./api";
import { notesQueryOptions } from "./queries";

export function Notes({ userId }: { userId: string }) {
  const queryOptions = notesQueryOptions(userId);
  const queryClient = useQueryClient();
  const notes = useQuery(queryOptions);
  const mutation = useMutation({
    mutationFn: createNote,
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryOptions.queryKey,
      });
    },
  });
  const form = useForm({
    defaultValues: { text: "" },
    validators: { onSubmit: CreateNoteInputSchema },
    onSubmit: async ({ value, formApi }) => {
      try {
        await mutation.mutateAsync(CreateNoteInputSchema.parse(value));
        formApi.reset();
      } catch {
        /* Mutation state owns safe feedback; keep the input for inspection. */
      }
    },
  });
  return (
    <>
      <div className="mb-8 max-w-lg">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          A little space for your ideas.
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          Start with a thought. See where it takes you.
        </p>
      </div>
      <Card className="gap-6 py-6">
        <CardHeader className="px-6">
          <h2 className="text-lg font-medium">Notes</h2>
          <p
            id="note-help"
            className="text-sm leading-relaxed text-muted-foreground"
          >
            Save a thought to come back to later.
          </p>
        </CardHeader>
        <CardContent className="space-y-5 px-6">
          <form
            noValidate
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!form.state.isSubmitting && !mutation.isPending)
                void form.handleSubmit();
            }}
          >
            <form.Field name="text">
              {(field) => (
                <div className="space-y-2">
                  <Label htmlFor="note">What’s on your mind?</Label>
                  <Input
                    id="note"
                    name={field.name}
                    placeholder="An idea worth exploring…"
                    maxLength={NOTE_TEXT_LIMIT}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      field.handleChange(event.target.value);
                      mutation.reset();
                    }}
                    disabled={mutation.isPending}
                    aria-invalid={field.state.meta.errors.length > 0}
                    aria-describedby={`note-help${field.state.meta.errors.length ? " note-error" : ""}`}
                  />
                  {field.state.meta.errors.length > 0 && (
                    <p
                      id="note-error"
                      role="alert"
                      className="text-sm text-destructive"
                    >
                      {field.state.meta.errors
                        .map((error) => error?.message)
                        .join(" ")}
                    </p>
                  )}
                </div>
              )}
            </form.Field>
            {mutation.isError && (
              <p role="alert" className="text-sm text-destructive">
                {mutation.error instanceof ApiError &&
                mutation.error.code === "invalid_input"
                  ? mutation.error.message
                  : "Could not confirm the save. Refresh notes before adding it again."}
              </p>
            )}
            <div className="flex justify-end">
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button
                    type="submit"
                    size="lg"
                    disabled={isSubmitting || mutation.isPending}
                  >
                    {isSubmitting || mutation.isPending
                      ? "Adding…"
                      : "Add note"}
                  </Button>
                )}
              </form.Subscribe>
            </div>
          </form>
          <section
            aria-label="Saved notes"
            aria-busy={notes.isFetching}
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-medium">Recent notes</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={notes.isFetching}
                onClick={() => {
                  void notes.refetch();
                }}
              >
                Refresh notes
              </Button>
            </div>
            {notes.isPending && (
              <p role="status" className="text-sm text-muted-foreground">
                Loading notes…
              </p>
            )}
            {notes.isError && (
              <p role="alert" className="text-sm text-destructive">
                Could not load notes. Try refreshing.
              </p>
            )}
            {notes.data && (
              <div aria-live="polite">
                {notes.data.notes.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No notes yet. Add your first thought above.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {notes.data.notes.map((note) => (
                      <li
                        key={note.id}
                        className="break-words rounded-md border p-3 text-sm"
                      >
                        {note.text}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Showing up to {NOTES_LIST_LIMIT} most recent notes.
            </p>
          </section>
        </CardContent>
      </Card>
    </>
  );
}
