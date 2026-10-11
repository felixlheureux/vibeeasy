import { Link } from "@tanstack/react-router";
import type {
  ProjectCreationTemplate,
  ProjectCreationTemplateKey,
} from "@vibeeasy/contracts";
import {
  CheckIcon,
  Gamepad2Icon,
  GlobeIcon,
  LayoutDashboardIcon,
  WrenchIcon,
} from "lucide-react";

// Presentation only: eligibility, order, copy and policy remain catalog-owned.
const starterIcons = {
  app: LayoutDashboardIcon,
  basic: WrenchIcon,
  website: GlobeIcon,
  game: Gamepad2Icon,
};

export function StarterChoices({
  templates,
  value,
  locked,
  onChange,
}: {
  templates: ProjectCreationTemplate[];
  value: ProjectCreationTemplateKey | "";
  locked: boolean;
  onChange: (entry: ProjectCreationTemplate) => void;
}) {
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="sr-only">Starter</legend>
      {templates.map((entry) => {
        const Icon = starterIcons[entry.key];
        return (
          <div
            key={entry.key}
            className="relative min-w-0 rounded-lg border has-[:checked]:border-primary has-[:checked]:bg-muted/40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <label className="flex cursor-pointer flex-col gap-3 p-4">
              <span className="flex items-center gap-3">
                <Icon
                  aria-hidden="true"
                  className="size-6 shrink-0 text-muted-foreground"
                />
                <span className="flex-1 font-semibold">{entry.name}</span>
                <input
                  type="radio"
                  name="template"
                  value={entry.key}
                  aria-label={entry.name}
                  disabled={locked}
                  checked={value === entry.key}
                  onChange={() => {
                    onChange(entry);
                  }}
                />
              </span>
              <span className="text-sm">{entry.description}</span>
              <span className="text-sm text-muted-foreground">
                Best for {entry.best_for}
              </span>
              <span className="mt-auto flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium">
                <span>
                  {entry.database.required
                    ? "Database included"
                    : entry.database.available
                      ? "Optional database"
                      : "No database"}
                </span>
                <span>
                  {entry.accounts.available
                    ? "Accounts included"
                    : "No accounts"}
                </span>
              </span>
              {value === entry.key && (
                <span className="flex items-center gap-1 text-xs font-medium">
                  <CheckIcon aria-hidden="true" className="size-3" />
                  Selected
                </span>
              )}
            </label>
            <details className="mx-4 mb-4 text-sm">
              <summary className="w-fit cursor-pointer underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
                Technical details
              </summary>
              <p className="mt-2 text-muted-foreground">
                {entry.technical_details}
              </p>
            </details>
          </div>
        );
      })}
    </fieldset>
  );
}

export function ProjectContext({
  selected,
  name,
  databaseEnabled,
  step,
}: {
  selected: ProjectCreationTemplate | undefined;
  name: string;
  databaseEnabled: boolean;
  step: number;
}) {
  return (
    <aside
      aria-label="Project context"
      className="min-w-0 space-y-4 p-1 text-sm [overflow-wrap:anywhere]"
    >
      <h2 className="font-semibold">Your starting point</h2>
      <dl className="space-y-3">
        <div>
          <dt className="text-muted-foreground">Starter</dt>
          <dd className="font-medium">
            {selected?.name ?? "Choose a starter"}
          </dd>
        </div>
        {name && (
          <div>
            <dt className="text-muted-foreground">Project name</dt>
            <dd>{name.trim()}</dd>
          </div>
        )}
        {selected && (
          <>
            <div>
              <dt className="text-muted-foreground">Database</dt>
              <dd>
                {selected.database.required
                  ? "Included and required"
                  : databaseEnabled
                    ? "On"
                    : "Off — can be enabled later"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Accounts</dt>
              <dd>
                {selected.accounts.available
                  ? "Included — application-owned"
                  : "Not included"}
              </dd>
            </div>
          </>
        )}
      </dl>
      <p className="border-t pt-4 text-muted-foreground">
        Creating prepares your Project for your agent. Building and publishing
        happen later.
      </p>
      {step === 2 && (
        <p className="text-muted-foreground">
          Give your agent a little context, or leave the idea blank and describe
          it in your conversation.
        </p>
      )}
    </aside>
  );
}

export function SetupChoiceLink() {
  return (
    <Link
      to="/projects/new"
      search={{}}
      className="inline-flex min-h-11 items-center text-sm underline"
    >
      Back to setup choice
    </Link>
  );
}
