import { ArrowLeftRight, RotateCcw, Thermometer } from "lucide-react";
import { useState } from "react";
import {
  type Conversion,
  conversionSchema,
  convertTemperature,
} from "../shared/contracts";
import { Button } from "./components/ui/button";

const labels = { celsius: "Celsius", fahrenheit: "Fahrenheit" };
const symbols = { celsius: "°C", fahrenheit: "°F" };
const format = (value: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 2 }).format(value);

export function App() {
  const [value, setValue] = useState("20");
  const [from, setFrom] = useState<Conversion["from"]>("celsius");
  const parsed = conversionSchema.safeParse({
    value: value.trim() ? Number(value) : Number.NaN,
    from,
  });
  const result = parsed.success ? convertTemperature(parsed.data) : null;
  const to = from === "celsius" ? "fahrenheit" : "celsius";

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-3xl flex-col justify-center px-5 py-12 sm:px-8">
      <header className="mb-8">
        <div className="mb-6 inline-flex size-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
          <Thermometer aria-hidden="true" />
        </div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          Everyday tools
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Temperature studio
        </h1>
        <p className="mt-3 max-w-md text-muted-foreground">
          A little clarity, whatever the weather. Convert between Celsius and
          Fahrenheit instantly.
        </p>
      </header>
      <section
        aria-label="Temperature converter"
        className="rounded-xl border bg-card p-5 shadow-sm sm:p-8"
      >
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label
              htmlFor="temperature"
              className="mb-2 block text-sm font-medium"
            >
              Temperature
            </label>
            <input
              id="temperature"
              type="number"
              step="any"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              aria-invalid={!parsed.success}
              aria-describedby={
                !parsed.success ? "temperature-error" : undefined
              }
              className="min-h-12 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          <div>
            <label htmlFor="unit" className="mb-2 block text-sm font-medium">
              From
            </label>
            <select
              id="unit"
              value={from}
              onChange={(event) =>
                setFrom(conversionSchema.shape.from.parse(event.target.value))
              }
              className="min-h-12 w-full rounded-lg border border-input bg-background px-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="celsius">Celsius (°C)</option>
              <option value="fahrenheit">Fahrenheit (°F)</option>
            </select>
          </div>
        </div>
        {!parsed.success && (
          <p
            id="temperature-error"
            role="alert"
            className="mt-3 text-sm text-destructive"
          >
            Enter a number between −1,000,000 and 1,000,000.
          </p>
        )}
        <div className="mt-8 rounded-lg bg-muted p-6">
          <p className="text-sm text-muted-foreground">In {labels[to]}</p>
          <output
            aria-label="Converted temperature"
            aria-live="polite"
            className="mt-2 block break-words text-4xl font-semibold tracking-tight sm:text-5xl"
          >
            {result ? `${format(result.value)} ${symbols[to]}` : "—"}
          </output>
          <p className="mt-3 text-sm text-muted-foreground">
            {from === "celsius"
              ? "°F = (°C × 9/5) + 32"
              : "°C = (°F − 32) × 5/9"}
          </p>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Button
            disabled={!result}
            onClick={() => {
              if (result) {
                setValue(String(result.value));
                setFrom(result.unit);
              }
            }}
          >
            <ArrowLeftRight aria-hidden="true" size={16} />
            Swap units
          </Button>
          <Button
            onClick={() => {
              setValue("20");
              setFrom("celsius");
            }}
          >
            <RotateCcw aria-hidden="true" size={16} />
            Reset
          </Button>
        </div>
      </section>
      <footer className="mt-6 text-sm text-muted-foreground">
        Calculated in your browser. No account, no saved history.
      </footer>
    </main>
  );
}
