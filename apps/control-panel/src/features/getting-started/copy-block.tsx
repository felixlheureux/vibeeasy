import { Check, Copy } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

/** Each keyed guide owns its copy feedback, including pending clipboard work. */
export function CopyBlock({
  value,
  title,
  label,
}: {
  value: string;
  title: string;
  label: string;
}) {
  const [status, setStatus] = useState<
    "idle" | "copying" | "copied" | "failed"
  >("idle");
  const statusId = useId();
  const live = useRef(false);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  return (
    <div className="min-w-0 rounded-lg border bg-muted/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <p className="text-sm font-medium">{title}</p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          aria-label={label}
          aria-describedby={statusId}
          disabled={status === "copying"}
          onClick={async () => {
            setStatus("copying");
            try {
              await navigator.clipboard.writeText(value);
              if (live.current) setStatus("copied");
            } catch {
              if (live.current) setStatus("failed");
            }
          }}
        >
          {status === "copied" ? (
            <Check aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )}
          {status === "copying"
            ? "Copying…"
            : status === "copied"
              ? "Copied"
              : "Copy"}
        </Button>
      </div>
      <p className="min-w-0 px-3 pt-3 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere] select-text">
        {value}
      </p>
      <p
        id={statusId}
        role="status"
        className="px-3 py-2 text-sm leading-relaxed text-muted-foreground"
      >
        {status === "copied"
          ? "Copied—paste it into your assistant."
          : status === "failed"
            ? "Could not copy. Select the text above and copy it manually."
            : null}
      </p>
    </div>
  );
}
