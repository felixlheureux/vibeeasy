import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

const choices = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

export function ThemeChoice() {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className="space-y-2 px-2 py-2">
      <legend className="text-xs font-medium text-sidebar-foreground/70">
        Appearance
      </legend>
      <div className="flex flex-wrap gap-1">
        {choices.map(({ value, label }) => (
          <Button
            key={value}
            type="button"
            variant={theme === value ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={theme === value}
            onClick={() => setTheme(value)}
          >
            {label}
          </Button>
        ))}
      </div>
    </fieldset>
  );
}
