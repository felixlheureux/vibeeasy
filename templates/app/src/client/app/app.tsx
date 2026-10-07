import { RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function App() {
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="mx-auto flex min-h-svh w-full max-w-3xl flex-col px-5 sm:px-8">
      <header className="flex items-center gap-3 py-8">
        <AppLogo className="size-8" />
        <span className="text-lg font-semibold tracking-tight">Untitled</span>
      </header>
      <main id="main" className="flex-1 py-10 sm:py-16">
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
            <h2 className="text-lg font-medium">Your draft</h2>
            <p
              id="draft-help"
              className="text-sm leading-relaxed text-muted-foreground"
            >
              A place to try an idea. This draft stays here until you reload.
            </p>
          </CardHeader>
          <CardContent className="space-y-5 px-6">
            <div className="space-y-2">
              <Label htmlFor="draft">What’s on your mind?</Label>
              <Input
                ref={input}
                id="draft"
                name="draft"
                placeholder="An idea worth exploring…"
                aria-describedby="draft-help"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
            </div>
            <div className="flex justify-end">
              <Button
                variant="secondary"
                size="lg"
                disabled={!draft}
                onClick={() => {
                  setDraft("");
                  input.current?.focus();
                }}
              >
                <RotateCcw aria-hidden="true" />
                Clear draft
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
      <footer className="py-6 text-sm text-muted-foreground">
        Room to make it yours.
      </footer>
    </div>
  );
}
