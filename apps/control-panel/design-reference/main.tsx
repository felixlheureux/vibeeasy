import { useForm } from "@tanstack/react-form";
import { Alert, AlertDescription, AlertTitle } from "@vibeeasy/ui/alert";
import { Badge } from "@vibeeasy/ui/badge";
import { Button } from "@vibeeasy/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@vibeeasy/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@vibeeasy/ui/field";
import { Input, Textarea } from "@vibeeasy/ui/input";
import { StatusBadge } from "@vibeeasy/ui/status-badge";
import { BookOpenIcon, FolderOpenIcon } from "lucide-react";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { z } from "zod";
import { panelVariants, SectionHeader } from "@/components/shell/content";
import { DashboardShell } from "@/components/shell/dashboard-shell";
import { shellNavigationLinkClass } from "@/components/shell/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ProjectAgentSetup } from "@/features/getting-started/project-agent-setup";
import "./style.css";

const localSchema = z.object({
  label: z.string().trim().min(1, "Enter a sample label."),
});
const variants = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const;
const tones = [
  "success",
  "warning",
  "danger",
  "information",
  "neutral",
] as const;
const sections = [
  "Actions",
  "Fields",
  "Statuses",
  "Surfaces",
  "Overlays",
  "Agent setup",
] as const;

function LocalForm() {
  const [feedback, setFeedback] = useState("No sample submitted.");
  const form = useForm({
    defaultValues: { label: "" },
    validators: { onSubmit: localSchema, onChange: localSchema },
    onSubmit: ({ value }) => {
      setFeedback(`Local sample accepted: ${value.label.trim()}`);
    },
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        void form.handleSubmit();
      }}
    >
      <form.Field name="label">
        {(field) => {
          const invalid =
            field.state.meta.isTouched && !field.state.meta.isValid;
          return (
            <Field data-invalid={invalid}>
              <FieldLabel htmlFor="sample-label">Sample label</FieldLabel>
              <Input
                id="sample-label"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                aria-invalid={invalid}
                aria-describedby={
                  invalid ? "sample-help sample-error" : "sample-help"
                }
              />
              <FieldDescription id="sample-help">
                Synthetic text only. Submission stays in this page.
              </FieldDescription>
              {invalid && (
                <FieldError
                  id="sample-error"
                  errors={field.state.meta.errors}
                />
              )}
            </Field>
          );
        }}
      </form.Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">Submit local sample</Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            form.reset();
            setFeedback("No sample submitted.");
          }}
        >
          Reset form
        </Button>
      </div>
      <p role="status" className="break-words text-sm text-muted-foreground">
        {feedback}
      </p>
    </form>
  );
}

function Reference() {
  const [dark, setDark] = useState(false);
  const [feedback, setFeedback] = useState("No local action selected.");
  return (
    <DashboardShell
      home={
        <a
          href="#actions"
          aria-label="Reference home"
          className="flex size-11 items-center justify-center rounded-md focus-visible:outline-2 focus-visible:outline-ring"
        >
          <img
            src={new URL("../public/vibeeasy-icon.png", import.meta.url).href}
            alt=""
            width={256}
            height={256}
            className="size-8 object-contain"
          />
        </a>
      }
      navigation={
        <>
          <a
            href="#actions"
            aria-current="page"
            className={shellNavigationLinkClass}
          >
            <FolderOpenIcon aria-hidden="true" className="size-5" />
            <span>Samples</span>
          </a>
          <a href="#overlays" className={shellNavigationLinkClass}>
            <BookOpenIcon aria-hidden="true" className="size-5" />
            <span>Overlays</span>
          </a>
        </>
      }
      accountActions={
        <DropdownMenuItem
          onClick={() => setFeedback("Local utility selected.")}
        >
          Local utility
        </DropdownMenuItem>
      }
      header={<span className="text-sm">Local shell composition</span>}
      pathname="/"
      navigationEffects={null}
    >
      <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 text-sm">
        <header className="space-y-4">
          <h1 className="text-2xl font-semibold">Offline design reference</h1>
          <p className="max-w-2xl text-muted-foreground">
            Actual VibeEasy components, synthetic states. This page has no
            account, Project or API connection. Edit paired colors in
            packages/ui/theme.css; inspect both appearances and keyboard focus.
          </p>
          <Button
            type="button"
            variant="outline"
            aria-pressed={dark}
            onClick={() => {
              const next = !dark;
              document.documentElement.classList.toggle("dark", next);
              setDark(next);
            }}
          >
            Dark preview
          </Button>
          <nav
            aria-label="Reference sections"
            className="flex flex-wrap gap-x-4 gap-y-2"
          >
            {sections.map((section) => (
              <a
                key={section}
                href={`#${section.toLowerCase()}`}
                className="underline underline-offset-4"
              >
                {section}
              </a>
            ))}
          </nav>
        </header>
        <div className="space-y-8">
          <section
            id="actions"
            aria-labelledby="actions-title"
            className="space-y-4"
          >
            <h2 id="actions-title" className="text-base font-semibold">
              Actions
            </h2>
            <div className="flex flex-wrap gap-3">
              {variants.map((variant) => (
                <Button
                  key={variant}
                  type="button"
                  variant={variant}
                  onClick={() =>
                    setFeedback(`Local ${variant} action selected.`)
                  }
                >
                  {variant === "default" ? "Primary action" : variant}
                </Button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="button" disabled>
                Disabled action
              </Button>
              <Button type="button" disabled aria-busy="true">
                Saving sample…
              </Button>
              <Button
                type="button"
                variant="outline"
                className="h-auto max-w-full whitespace-normal text-left"
                onClick={() => setFeedback("Local long-label action selected.")}
              >
                A longer synthetic action label that wraps on a narrow viewport
              </Button>
            </div>
            <p role="status" className="text-muted-foreground">
              {feedback}
            </p>
          </section>
          <section
            id="fields"
            aria-labelledby="fields-title"
            className="space-y-4"
          >
            <h2 id="fields-title" className="text-base font-semibold">
              Fields
            </h2>
            <Card className="max-w-lg">
              <CardHeader>
                <CardTitle>Local Form interaction</CardTitle>
              </CardHeader>
              <CardContent>
                <LocalForm />
              </CardContent>
            </Card>
            <Field>
              <FieldLabel htmlFor="sample-multiline">
                Multiline context
              </FieldLabel>
              <Textarea
                id="sample-multiline"
                placeholder="A local-only multiline sample"
                rows={4}
              />
              <FieldDescription>Enter inserts a line break.</FieldDescription>
            </Field>
            <Field data-invalid="true" className="max-w-lg">
              <FieldLabel htmlFor="invalid-sample">
                Invalid field sample
              </FieldLabel>

              <Input
                id="invalid-sample"
                defaultValue="Synthetic invalid value"
                aria-invalid="true"
                aria-describedby="invalid-error"
              />
              <FieldError id="invalid-error">
                Synthetic error: review this sample value.
              </FieldError>
            </Field>
            <Field data-disabled="true" className="max-w-lg">
              <FieldLabel htmlFor="pending-sample">
                Pending field sample
              </FieldLabel>
              <Input
                id="pending-sample"
                value="Synthetic pending value"
                disabled
                aria-busy="true"
              />
            </Field>
          </section>
          <section
            id="statuses"
            aria-labelledby="statuses-title"
            className="space-y-4"
          >
            <h2 id="statuses-title" className="text-base font-semibold">
              Statuses
            </h2>
            <div className="flex flex-wrap gap-3">
              {tones.map((tone) => (
                <StatusBadge key={tone} tone={tone} label={`${tone} sample`} />
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              {(
                ["default", "secondary", "outline", "destructive"] as const
              ).map((variant) => (
                <Badge key={variant} variant={variant}>
                  {variant} badge
                </Badge>
              ))}
            </div>
            <Alert>
              <AlertTitle>Synthetic information</AlertTitle>
              <AlertDescription>
                This is an offline presentation sample.
              </AlertDescription>
            </Alert>
            <Alert variant="destructive">
              <AlertTitle>Synthetic unknown outcome</AlertTitle>
              <AlertDescription>
                Acknowledgement unavailable. Inspect before repeating. No real
                operation occurred here.
              </AlertDescription>
            </Alert>
          </section>
          <section
            id="surfaces"
            aria-labelledby="surfaces-title"
            className="space-y-4"
          >
            <h2 id="surfaces-title" className="text-base font-semibold">
              Surfaces
            </h2>
            <section
              className={panelVariants()}
              aria-labelledby="sample-setting-heading"
            >
              <SectionHeader
                heading={
                  <h3
                    id="sample-setting-heading"
                    className="text-base font-semibold"
                  >
                    Synthetic read-only setting
                  </h3>
                }
              >
                <p className="text-muted-foreground">
                  The same surface and heading rhythm used by Account and
                  Security.
                </p>
              </SectionHeader>
              <p className="[overflow-wrap:anywhere]">
                synthetic-long-readable-setting@example.invalid
              </p>
            </section>
            <div className="grid gap-4 sm:grid-cols-2">
              <section className={panelVariants({ treatment: "empty" })}>
                <h3 className="font-semibold">Synthetic empty state</h3>
                <p>No samples to display.</p>
              </section>
              <Card aria-busy="true">
                <CardHeader>
                  <CardTitle>Synthetic initial loading</CardTitle>
                </CardHeader>
                <CardContent>
                  <span className="sr-only">Loading sample</span>
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </CardContent>
              </Card>
            </div>
            <Card>
              <CardHeader>
                <SectionHeader
                  heading={
                    <h3 className="font-semibold">
                      Synthetic table composition
                    </h3>
                  }
                  actions={<Button variant="outline">Sample refresh</Button>}
                >
                  <p className="text-muted-foreground" role="status">
                    Refreshing sample… existing rows stay visible.
                  </p>
                </SectionHeader>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableCaption>
                    Local table primitives; these rows are not Projects.
                  </TableCaption>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Sample label</TableHead>
                      <TableHead scope="col">State</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="whitespace-normal break-words">
                        Short label
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone="neutral" label="Idle sample" />
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="whitespace-normal break-words">
                        A much longer synthetic label demonstrating responsive
                        text wrapping 長い 🦊
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <StatusBadge
                          tone="warning"
                          label="Needs review sample"
                        />
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </section>
          <section id="agent-setup" className="space-y-4">
            <ProjectAgentSetup
              projectId="prj_01arz3ndektsv4rrffq69g5fav"
              name={'Synthetic Project "長い名前" 🦊 '.repeat(4)}
              idea={"A private synthetic idea\nwith multiline context."}
            />
          </section>
          <section
            id="overlays"
            aria-labelledby="overlays-title"
            className="space-y-4"
          >
            <h2 id="overlays-title" className="text-base font-semibold">
              Overlays
            </h2>
            <p className="text-muted-foreground">
              Real menu and Sheet portals. Try keyboard navigation and Escape
              focus return in both themes.
            </p>
            <div className="flex flex-wrap gap-3">
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button type="button" variant="outline" />}
                >
                  Sample menu
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  <DropdownMenuItem
                    onClick={() => setFeedback("Local menu action selected.")}
                  >
                    Local menu action
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled>
                    Unavailable sample
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Sheet>
                <SheetTrigger
                  render={<Button type="button" variant="outline" />}
                >
                  Sample Sheet
                </SheetTrigger>
                <SheetContent>
                  <SheetHeader>
                    <SheetTitle>Offline Sheet sample</SheetTitle>
                    <SheetDescription>
                      Synthetic dialog content. Escape closes and restores
                      trigger focus.
                    </SheetDescription>
                  </SheetHeader>
                </SheetContent>
              </Sheet>
            </div>
            <p className="text-muted-foreground">
              The actual shell above uses synthetic navigation and account
              slots. No private feature, session or API is connected.
            </p>
          </section>
        </div>
      </div>
    </DashboardShell>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing offline reference root");
createRoot(root).render(<Reference />);
