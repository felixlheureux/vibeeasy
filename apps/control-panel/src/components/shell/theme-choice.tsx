import { useTheme } from "next-themes";

import { panelVariants, SectionHeader } from "./content";

const choices = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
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
          Choose a theme for this browser. System follows your device’s
          appearance.
        </p>
      </SectionHeader>
      <fieldset aria-describedby="theme-description">
        <legend className="sr-only">Appearance</legend>
        <div className="flex flex-wrap gap-2">
          {choices.map(({ value, label }) => (
            <label
              key={value}
              className="flex cursor-pointer items-center gap-2 min-h-11 rounded-md border px-3 py-2 text-sm has-checked:border-foreground has-checked:bg-accent has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="radio"
                name="appearance"
                value={value}
                checked={(theme ?? "system") === value}
                onChange={() => setTheme(value)}
                className="accent-current"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
