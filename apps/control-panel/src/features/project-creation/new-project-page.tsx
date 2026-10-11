import { useForm } from "@tanstack/react-form";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Link,
  useBlocker,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import {
  asProjectId,
  ControlPanelCreateProjectInputSchema,
  MAX_PROJECT_DESCRIPTION_LENGTH,
  type ProjectCreationTemplateKey,
  ProjectDescriptionSchema,
  ProjectNameSchema,
  type ProjectResource,
} from "@vibeeasy/contracts";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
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
import {
  ProjectContext,
  SetupChoiceLink,
  StarterChoices,
} from "./creation-presentation";
import { useProjectHandoff } from "./handoff-scope";
import { LegacyProjectHandoff } from "./project-handoff";
import { creationCatalogQuery } from "./queries";

const creationWidth = "mx-auto w-full min-w-0 max-w-6xl space-y-6 px-4 lg:px-6";

// Form input becomes the durable Project description on confirmed creation.
const IDEA_LIMIT = MAX_PROJECT_DESCRIPTION_LENGTH;
const ideaSchema = ProjectDescriptionSchema;
const formSchema = ControlPanelCreateProjectInputSchema.extend({
  idea: ideaSchema,
});

export function NewProjectPage({
  projectId,
}: {
  projectId?: string | undefined;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const handoff = useProjectHandoff();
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
  const previousStep = useRef(step);
  const controller = useRef<AbortController | null>(null);
  const committed = useRef(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [inspectOnly, setInspectOnly] = useState(false);
  const [existing, setExisting] = useState<ProjectResource | null>(null);
  const [created, setCreated] = useState<Pick<
    ProjectResource,
    "id" | "name"
  > | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (previousStep.current !== step) heading.current?.focus();
    previousStep.current = step;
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
        // Explicitly map the Form idea to the canonical Project description.
        const input = ControlPanelCreateProjectInputSchema.parse({
          name: value.name,
          description: value.idea,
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
        committed.current = true;
        setCreated({ id: result.id, name: result.name });
        handoff.publish({
          projectId: asProjectId(result.id),
        });
        form.resetField("idea");
        // The mutation is committed. Navigation must never re-enter create recovery.
        try {
          await navigate({
            to: "/projects/$projectId",
            params: { projectId: result.id },
            search: {},
            replace: true,
          });
          // A blocked navigation can resolve without committing the destination.
          if (
            scope.isCurrent() &&
            router.state.location.pathname === "/projects/new"
          )
            setFeedback(
              "Your Project was created, but could not be opened. Use the link to continue.",
            );
        } catch {
          if (scope.isCurrent())
            setFeedback(
              "Your Project was created, but could not be opened. Use the link to continue.",
            );
        }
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
  useBlocker({
    enableBeforeUnload: () =>
      !committed.current &&
      Boolean(form.state.values.template || controller.current || inspectOnly),
    shouldBlockFn: ({ next }) => {
      if (committed.current || !scope.isCurrent()) return false;
      // Keep unresolved creation in its inspection UI; Back cannot remount a fresh create Form.
      if (
        (controller.current || inspectOnly) &&
        next.pathname === "/projects/new"
      ) {
        setFeedback(
          "Creation is still unconfirmed. Check Projects here before changing setup.",
        );
        return true;
      }
      if (
        !form.state.values.template &&
        !form.state.values.name &&
        !form.state.values.idea
      )
        return false;
      return !window.confirm(
        inspectOnly || controller.current
          ? "Creation is unconfirmed. Check Projects before creating again. Leave this setup?"
          : "Leave this setup? Your unsaved choices will be discarded.",
      );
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

  const creationHeader = (
    <SectionHeader
      actions={
        <div className="flex flex-wrap items-center gap-4">
          <SetupChoiceLink />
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
        </div>
      }
      heading={
        <h1 id="page-title" className="text-2xl font-semibold tracking-tight">
          {firstProject ? "Create your first Project" : "Create a Project"}
        </h1>
      }
    >
      <p className="text-muted-foreground">
        Choose a starting point. Your agent builds it with you.
      </p>
    </SectionHeader>
  );

  if (created)
    return (
      <section className={creationWidth}>
        <h1 className="text-2xl font-semibold">Project created</h1>
        <p role={feedback ? "alert" : "status"}>
          {feedback ?? "Opening your Project…"}
        </p>
        <Link
          to="/projects/$projectId"
          params={{ projectId: created.id }}
          search={{}}
          className="underline"
        >
          Open {created.name}
        </Link>
      </section>
    );
  if (projectId) return <LegacyProjectHandoff projectId={projectId} />;
  if (catalog.isPending || catalog.isError || !catalog.data.templates.length)
    return (
      <section className={creationWidth}>
        {creationHeader}
        {catalog.isPending ? (
          <p role="status">Loading starters…</p>
        ) : catalog.isError ? (
          <ReadError
            error={catalog.error}
            resource="Starters"
            retry={() => void catalog.refetch()}
          />
        ) : (
          <p role="status">
            No starters are currently available. Try again later.
          </p>
        )}
      </section>
    );

  return (
    <section className={creationWidth}>
      {creationHeader}
      <ol
        aria-label="Creation steps"
        className="grid grid-cols-3 gap-2 text-sm text-muted-foreground"
      >
        {["Starter", "Name and idea", "Review"].map((label, index) => (
          <li
            key={label}
            aria-current={step === index + 1 ? "step" : undefined}
            className="flex min-w-0 items-start gap-2 border-b-2 pb-3 aria-[current=step]:border-primary aria-[current=step]:font-semibold aria-[current=step]:text-foreground"
          >
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs">
              {index + 1}
            </span>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (form.state.isSubmitting || controller.current || inspectOnly)
            return;
          if (step === 1) {
            const selected = catalog.data.templates.find(
              (entry) => entry.key === form.state.values.template,
            );
            if (selected) {
              // Explicit Continue accepts the displayed required policy after a refetch;
              // checking an already selected native radio cannot emit another change.
              if (selected.database.required)
                form.setFieldValue("database_enabled", true);
              setStep(2);
            }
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
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]"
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
                <div className={panelVariants({ treatment: "surface" })}>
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
                  {step === 1 && (
                    <form.Field name="template">
                      {(field) => (
                        <StarterChoices
                          templates={catalog.data.templates}
                          value={field.state.value}
                          locked={locked}
                          onChange={(entry) => {
                            field.handleChange(entry.key);
                            form.setFieldValue(
                              "database_enabled",
                              entry.database.required ||
                                entry.database.default_enabled,
                            );
                          }}
                        />
                      )}
                    </form.Field>
                  )}
                  {step === 2 && (
                    <>
                      <p className="text-sm text-muted-foreground">
                        {selected
                          ? `Starting with ${selected.name}.`
                          : "Your starter selection needs attention; go Back to choose an available starter."}
                      </p>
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
                            <Textarea
                              id="project-idea"
                              rows={5}
                              placeholder="For example, a tool to plan weekly meals and share a shopping list."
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
                              Saved to your Project and included in the prompt
                              you copy for your agent.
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
                              {selected.database.required ? (
                                <span>Database — included and required</span>
                              ) : (
                                <>
                                  <input
                                    type="checkbox"
                                    name="database_enabled"
                                    checked={
                                      selected.database.required ||
                                      field.state.value
                                    }
                                    disabled={
                                      locked || selected.database.required
                                    }
                                    onChange={(event) =>
                                      field.handleChange(event.target.checked)
                                    }
                                  />
                                  Database (optional)
                                </>
                              )}
                            </FieldLabel>
                            <FieldDescription>
                              Save shared data in your application. Your
                              assistant adds the database code when you need it.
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
                              Users register and sign in through your
                              application. Public signup starts open; your
                              assistant can change the registration policy in
                              source. No application user is created here.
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
                      <dl className="grid min-w-0 grid-cols-1 gap-x-4 gap-y-2 border-t pt-4 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
                        <dt className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-start">
                          Project
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            disabled={locked}
                            onClick={() => setStep(2)}
                          >
                            Edit name and idea
                          </Button>
                        </dt>
                        <dd className="min-w-0 [overflow-wrap:anywhere]">
                          {values.name.trim()}
                        </dd>
                        <dt className="flex flex-wrap items-center justify-between gap-2 sm:flex-col sm:items-start">
                          Starter
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            disabled={locked}
                            onClick={() => setStep(1)}
                          >
                            Edit starter
                          </Button>
                        </dt>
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
                  {!selected && step > 1 && (
                    <Alert role="alert">
                      <AlertDescription>
                        This starter is no longer available. Your inputs are
                        preserved; go Back to choose an available starter.
                      </AlertDescription>
                    </Alert>
                  )}
                  {selected?.database.required &&
                    !values.database_enabled &&
                    step === 3 && (
                      <Alert role="alert">
                        <AlertDescription>
                          The starter's database policy changed. Go Back to the
                          starter step to review its required database, then
                          Continue.
                        </AlertDescription>
                      </Alert>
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
                  <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
                    {step > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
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
                        !selected ||
                        (step === 3 &&
                          selected.database.required &&
                          !values.database_enabled)
                      }
                    >
                      {submitting
                        ? "Creating Project…"
                        : step === 3
                          ? "Create Project"
                          : "Continue"}
                    </Button>
                  </div>
                </div>
                <ProjectContext
                  selected={selected}
                  name={values.name}
                  databaseEnabled={values.database_enabled}
                  step={step}
                />
              </>
            );
          }}
        </form.Subscribe>
      </form>
    </section>
  );
}
