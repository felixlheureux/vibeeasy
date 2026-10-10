import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

import { panelVariants, SectionHeader } from "./content";

const choices = [
  {
    value: "light",
    label: "Light",
    description: "Always use light appearance.",
    icon: Sun,
  },
  {
    value: "dark",
    label: "Dark",
    description: "Always use dark appearance.",
    icon: Moon,
  },
  {
    value: "system",
    label: "System",
    description: "Match your device’s appearance.",
    icon: Monitor,
  },
] as const;

export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  return (
    <section className={panelVariants()} aria-labelledby="theme-heading">
      <SectionHeader
        heading={
          <h2 id="theme-heading" className="text-base font-semibold">
            Theme
          </h2>
        }
      >
        <p id="theme-description" className="text-sm text-muted-foreground">
          Choose how VibeEasy looks in this browser. Changes apply immediately.
        </p>
      </SectionHeader>
      <fieldset aria-describedby="theme-description">
        <legend className="sr-only">Appearance</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          {choices.map(({ value, label, description, icon: Icon }) => (
            <label
              key={value}
              className="flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-4 text-sm has-checked:border-foreground has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring sm:flex-col"
            >
              <Icon
                aria-hidden="true"
                className="size-6 shrink-0 text-muted-foreground"
              />
              <span className="min-w-0 flex-1 space-y-2">
                <span className="flex items-center gap-2 font-medium">
                  <input
                    type="radio"
                    name="appearance"
                    value={value}
                    aria-label={label}
                    aria-describedby={`theme-${value}-description`}
                    checked={(theme ?? "system") === value}
                    onChange={() => setTheme(value)}
                    className="size-4 shrink-0 accent-current"
                  />
                  {label}
                </span>
                <span
                  id={`theme-${value}-description`}
                  className="block text-muted-foreground"
                >
                  {description}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
