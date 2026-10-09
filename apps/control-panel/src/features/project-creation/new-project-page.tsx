import { useForm } from "@tanstack/react-form";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ControlPanelCreateProjectInputSchema,
  type ProjectCreationTemplateKey,
  ProjectNameSchema,
  type ProjectResource,
} from "@vibeeasy/contracts";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { contentVariants } from "@/components/shell/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  ApiFailure,
  HttpFailure,
  MutationOutcomeUnknown,
} from "@/lib/api/client";
import { browserConfig } from "@/lib/env";
import { queryKeys } from "@/lib/query/keys";
import { useAccountScope } from "@/lib/query/scope";
import { readProjects } from "../projects/api";
import { ReadError } from "../projects/components/read-error";
import { isEmptyAccount, projectsQuery } from "../projects/queries";
import { createProject } from "./api";
import { ProjectHandoff, RefreshedProjectHandoff } from "./project-handoff";
import { creationCatalogQuery } from "./queries";

// Client-only handoff context; never passed to a mutation, cache, URL or storage.
const IDEA_LIMIT = 2000;
const ideaSchema = z
  .string()
  .max(IDEA_LIMIT, "Keep your idea to 2,000 characters or fewer.");
const formSchema = ControlPanelCreateProjectInputSchema.extend({
  idea: ideaSchema,
});

export function NewProjectPage({
  projectId,
}: {
  projectId?: string | undefined;
}) {
  const navigate = useNavigate();
  const [handoffIdea, setHandoffIdea] = useState<string>();
  const [starterName, setStarterName] = useState<string>();
  const scope = useAccountScope();
  const client = useQueryClient();
  const accountOptions = projectsQuery(scope.accountScope, "", true);
  // Observe the landing's scoped read without fetching again or changing Form identity.
  const account = useInfiniteQuery({ ...accountOptions, enabled: false });
  const accountFresh =
    client
      .getQueryCache()
      .find({
        queryKey: queryKeys.projectsInfinite(scope.accountScope, "", true),
      })
      ?.isStaleByTime(browserConfig.productStaleMs) === false;
  const firstProject =
    account.isSuccess &&
    accountFresh &&
    account.fetchStatus === "idle" &&
    isEmptyAccount(account.data);
  const catalog = useQuery({
    ...creationCatalogQuery(scope.accountScope),
    enabled: !projectId,
  });
  const [step, setStep] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const controller = useRef<AbortController | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inspectOnly, setInspectOnly] = useState(false);
  const [existing, setExisting] = useState<ProjectResource | null>(null);
  const [created, setCreated] = useState<ProjectResource | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (step > 1) heading.current?.focus();
  }, [step]);

  const failure = (error: unknown) => {
    const status =
      error instanceof ApiFailure
        ? error.problem.status
        : error instanceof HttpFailure
          ? error.status
          : undefined;
    if (status === 401)
      void client.invalidateQueries({ queryKey: queryKeys.identity() });
    setFeedback(
      status === 401
        ? "Your session expired. Sign in again."
        : status === 403
          ? "You do not have permission to create this Project."
          : status === 409
            ? "This name or starter conflicts with an existing Project. Check Projects or choose another name."
            : "Project could not be created. Your choices are preserved; check them and try again.",
    );
  };
  const mutation = useMutation({
    retry: false,
    mutationFn: (
      input: z.infer<typeof ControlPanelCreateProjectInputSchema>,
    ) => {
      const request = controller.current;
      if (!request) throw new Error("Creation request is unavailable");
      return createProject(input, request.signal);
    },
  });
  const form = useForm({
    defaultValues: {
      template: "" as ProjectCreationTemplateKey | "",
      name: "",
      idea: "",
      database_enabled: false,
    },
    validators: { onSubmit: formSchema },
    onSubmit: async ({ value }) => {
      if (controller.current || inspectOnly || created) return;
      const selected = catalog.data?.templates.find(
        (entry) => entry.key === value.template,
      );
      if (
        !selected ||
        (selected.database.required && !value.database_enabled)
      ) {
        setFeedback(
          "This starter is no longer available with these choices. Check the starter catalog.",
        );
        return;
      }
      const request = new AbortController();
      controller.current = request;
      setFeedback(null);
      try {
        // Explicit selection excludes all UI-only fields, including idea and roadmap copy.
        const input = ControlPanelCreateProjectInputSchema.parse({
          name: value.name,
          template: value.template,
          database_enabled: value.database_enabled,
        });
        const result = await mutation.mutateAsync(input);
        if (request.signal.aborted || !scope.isCurrent()) return;
        client.setQueryData(
          queryKeys.project(scope.accountScope, result.id),
          result,
        );
        void client.invalidateQueries({
          queryKey: queryKeys.projectsLists(scope.accountScope),
        });
        setHandoffIdea(value.idea);
        setStarterName(selected.name);
        setCreated(result);
        void navigate({
          to: "/projects/new",
          search: { project_id: result.id },
          replace: true,
        });
        form.resetField("idea");
      } catch (error) {
        if (request.signal.aborted || !scope.isCurrent()) return;
        if (
          error instanceof MutationOutcomeUnknown ||
          (error instanceof ApiFailure &&
            error.problem.retry === "inspect_first")
        ) {
          setInspectOnly(true);
          setFeedback(
            "Creation could not be confirmed. Check Projects before trying again.",
          );
        } else failure(error);
      } finally {
        controller.current = null;
      }
    },
  });
  const inspection = useMutation({
    retry: false,
    mutationFn: async () => {
      if (controller.current) return;
      const request = new AbortController();
      controller.current = request;
      try {
        const name = ProjectNameSchema.parse(form.state.values.name);
        const page = await readProjects(name, true, undefined, request.signal);
        if (request.signal.aborted || !scope.isCurrent()) return;
        const match = page.data.find((project) => project.name === name);
        if (match) {
          setExisting(match);
          setFeedback(
            "A Project with this name exists. Open it to inspect your Project. Creation will not be repeated here.",
          );
        } else if (page.has_more) {
          setFeedback(
            "The search has more results. Review Projects before creating again; the outcome is still unknown.",
          );
        } else {
          setInspectOnly(false);
          setFeedback(
            "No Project with this name was found. You can explicitly try creating it again.",
          );
        }
      } catch (error) {
        if (request.signal.aborted || !scope.isCurrent()) return;
        failure(error);
        setFeedback(
          "Could not inspect Projects. Creation is still unconfirmed; check Projects before trying again.",
        );
      } finally {
        controller.current = null;
      }
    },
  });

  if (created)
    return (
      <ProjectHandoff
        project={created}
        starter={starterName}
        idea={handoffIdea}
      />
    );
  if (projectId) return <RefreshedProjectHandoff projectId={projectId} />;
  if (catalog.isPending)
    return (
      <p role="status" className={contentVariants({ width: "form" })}>
        Loading starters…
      </p>
    );
  if (catalog.isError)
    return (
      <div className={contentVariants({ width: "form" })}>
        <ReadError
          error={catalog.error}
          resource="Starters"
          retry={() => void catalog.refetch()}
        />
      </div>
    );
  if (!catalog.data.templates.length)
    return (
      <p role="status" className={contentVariants({ width: "form" })}>
        No starters are currently available. Try again later.
      </p>
    );

  return (
    <section className={contentVariants({ width: "form" })}>
      {firstProject && (
        <h2 className="text-xl font-semibold">Create your first Project</h2>
      )}
      {account.isSuccess &&
      accountFresh &&
      account.fetchStatus === "idle" &&
      account.data.pages.some((page) => page.data.length > 0) ? (
        <Link to="/" search={{}} className="text-sm underline">
          Back to Projects
        </Link>
      ) : (
        <Link to="/guide" className="text-sm underline">
          Not now — visit Guide
        </Link>
      )}
      <ol
        aria-label="Creation steps"
        className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground"
      >
        {["Starter", "Name and idea", "Capabilities"].map((label, index) => (
          <li
            key={label}
            aria-current={step === index + 1 ? "step" : undefined}
            className="aria-[current=step]:font-semibold aria-[current=step]:text-foreground"
          >
            {index + 1}. {label}
          </li>
        ))}
      </ol>
      <h2
        ref={heading}
        tabIndex={-1}
        className="text-lg font-semibold outline-none"
      >
        {step === 1
          ? "Choose a starter"
          : step === 2
            ? "Name your Project"
            : "Capabilities and summary"}
      </h2>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting || controller.current || inspectOnly)
            return;
          if (step === 1) {
            if (form.state.values.template) setStep(2);
          } else if (step === 2) {
            void Promise.all([
              form.validateField("name", "submit"),
              form.validateField("idea", "submit"),
            ]).then(() => {
              if (
                ProjectNameSchema.safeParse(form.state.values.name).success &&
                ideaSchema.safeParse(form.state.values.idea).success
              )
                setStep(3);
              else
                document
                  .getElementById(
                    !ProjectNameSchema.safeParse(form.state.values.name).success
                      ? "project-name"
                      : "project-idea",
                  )
                  ?.focus();
            });
          } else void form.handleSubmit();
        }}
        className="space-y-5"
      >
        <form.Subscribe
          selector={(state) => [state.values, state.isSubmitting] as const}
        >
          {([values, submitting]) => {
            const selected = catalog.data.templates.find(
              (entry) => entry.key === values.template,
            );
            const locked = submitting || inspectOnly || inspection.isPending;
            return (
              <>
                {step === 1 && (
                  <form.Field name="template">
                    {(field) => (
                      <fieldset className="grid gap-3 sm:grid-cols-2">
                        <legend className="sr-only">Starter</legend>
                        {catalog.data.templates.map((entry) => (
                          <div
                            key={entry.key}
                            className="min-w-0 rounded-lg border p-4 has-[:checked]:border-foreground has-[:checked]:bg-muted/40"
                          >
                            <label className="flex cursor-pointer items-center gap-2 font-medium">
                              <input
                                type="radio"
                                name="template"
                                value={entry.key}
                                checked={field.state.value === entry.key}
                                onChange={() => {
                                  field.handleChange(entry.key);
                                  form.setFieldValue(
                                    "database_enabled",
                                    entry.database.required ||
                                      entry.database.default_enabled,
                                  );
                                }}
                              />
                              {entry.name}
                            </label>
                            <p className="mt-2 text-sm">{entry.description}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              Best for {entry.best_for}
                            </p>
                            <details className="mt-3 text-sm">
                              <summary className="cursor-pointer underline-offset-4 focus-visible:outline-2">
                                Technical details
                              </summary>
                              <p className="mt-2 text-muted-foreground">
                                {entry.technical_details}
                              </p>
                            </details>
                          </div>
                        ))}
                      </fieldset>
                    )}
                  </form.Field>
                )}
                {step === 2 && (
                  <>
                    <form.Field
                      name="name"
                      validators={{
                        onBlur: ProjectNameSchema,
                        onChange: ProjectNameSchema,
                        onSubmit: ProjectNameSchema,
                      }}
                    >
                      {(field) => (
                        <Field
                          data-invalid={field.state.meta.errors.length > 0}
                        >
                          <FieldLabel htmlFor="project-name">
                            Project name
                          </FieldLabel>
                          <Input
                            id="project-name"
                            name="name"
                            autoComplete="off"
                            value={field.state.value}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            onBlur={field.handleBlur}
                            aria-invalid={field.state.meta.errors.length > 0}
                            aria-describedby="project-name-error"
                          />
                          <FieldError
                            id="project-name-error"
                            errors={field.state.meta.errors}
                          />
                        </Field>
                      )}
                    </form.Field>
                    <form.Field
                      name="idea"
                      validators={{
                        onChange: ideaSchema,
                        onSubmit: ideaSchema,
                      }}
                    >
                      {(field) => (
                        <Field
                          data-invalid={field.state.meta.errors.length > 0}
                        >
                          <FieldLabel htmlFor="project-idea">
                            What do you want to build? (optional)
                          </FieldLabel>
                          <Input
                            id="project-idea"
                            name="idea"
                            autoComplete="off"
                            maxLength={IDEA_LIMIT}
                            value={field.state.value}
                            onChange={(event) =>
                              field.handleChange(event.target.value)
                            }
                            onBlur={field.handleBlur}
                            aria-invalid={field.state.meta.errors.length > 0}
                            aria-describedby="idea-help idea-error"
                          />
                          <FieldDescription id="idea-help">
                            Kept only in this creation flow; it is not saved to
                            your Project.
                          </FieldDescription>
                          <FieldError
                            id="idea-error"
                            errors={field.state.meta.errors}
                          />
                        </Field>
                      )}
                    </form.Field>
                  </>
                )}
                {step === 3 && selected && (
                  <>
                    <form.Field name="database_enabled">
                      {(field) => (
                        <Field>
                          <FieldLabel className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              name="database_enabled"
                              checked={
                                selected.database.required || field.state.value
                              }
                              disabled={locked || selected.database.required}
                              onChange={(event) =>
                                field.handleChange(event.target.checked)
                              }
                            />
                            Database
                            {selected.database.required
                              ? " — included and required"
                              : " (optional)"}
                          </FieldLabel>
                          <FieldDescription>
                            Save shared data in your application. Your assistant
                            adds the database code when you need it.
                          </FieldDescription>
                        </Field>
                      )}
                    </form.Field>
                    <div className="space-y-2 text-sm">
                      {selected.accounts.available ? (
                        <>
                          <p className="font-medium">
                            Accounts included — required
                          </p>
                          <p className="text-muted-foreground">
                            Users register and sign in through your application.
                            Public signup starts open; your assistant can change
                            the registration policy in source. No application
                            user is created here.
                          </p>
                        </>
                      ) : (
                        <p className="text-muted-foreground">
                          Accounts are not included with this starter.
                        </p>
                      )}
                      {selected.coming_later.map((label) => (
                        <p key={label} className="text-muted-foreground">
                          {label} — Coming later
                        </p>
                      ))}
                    </div>
                    <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-lg border p-4 text-sm">
                      <dt>Project</dt>
                      <dd className="break-words">{values.name.trim()}</dd>
                      <dt>Starter</dt>
                      <dd>{selected.name}</dd>
                      <dt>Database</dt>
                      <dd>
                        {selected.database.required || values.database_enabled
                          ? "On"
                          : "Off"}
                      </dd>
                      {selected.accounts.available && (
                        <>
                          <dt>Accounts</dt>
                          <dd>Included</dd>
                        </>
                      )}
                    </dl>
                  </>
                )}
                {feedback && (
                  <Alert role="alert">
                    <AlertDescription>
                      {feedback}
                      {existing && (
                        <Link
                          to="/projects/$projectId"
                          params={{ projectId: existing.id }}
                          className="ml-2 underline"
                        >
                          Open existing Project
                        </Link>
                      )}
                      {inspectOnly && !existing && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={inspection.isPending}
                          onClick={() => inspection.mutate()}
                        >
                          {inspection.isPending
                            ? "Checking Projects…"
                            : "Check Projects"}
                        </Button>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
                <div className="flex flex-wrap gap-2">
                  {step > 1 && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={locked}
                      onClick={() => {
                        setFeedback(null);
                        setStep(step - 1);
                      }}
                    >
                      Back
                    </Button>
                  )}
                  <Button
                    type="submit"
                    disabled={
                      locked ||
                      (step === 1 && !values.template) ||
                      (step === 3 && !selected)
                    }
                  >
                    {submitting
                      ? "Creating Project…"
                      : step === 3
                        ? "Create Project"
                        : "Continue"}
                  </Button>
                </div>
              </>
            );
          }}
        </form.Subscribe>
      </form>
    </section>
  );
}
