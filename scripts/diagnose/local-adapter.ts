import { existsSync, readFileSync } from "node:fs";
import { buildDiagnosticReport } from "./model.js";
import type {
  DiagnosticLookup,
  DiagnosticQueryAdapter,
  DiagnosticQueryOptions,
  DiagnosticQueryResult,
} from "./types.js";

export class DiagnosticQueryError extends Error {
  constructor(
    message: string,
    public readonly cause?: unknown,
  ) {
    super(message);
    this.name = "DiagnosticQueryError";
  }
}

export interface LocalAdapterOptions {
  events?: unknown[];
  filePath?: string;
}

export class LocalDiagnosticAdapter implements DiagnosticQueryAdapter {
  private inMemoryEvents?: unknown[];
  private filePath?: string;

  constructor(options: LocalAdapterOptions | unknown[]) {
    if (Array.isArray(options)) {
      this.inMemoryEvents = options;
    } else {
      this.inMemoryEvents = options.events;
      this.filePath = options.filePath;
    }
  }

  async query(
    lookup: DiagnosticLookup,
    options?: DiagnosticQueryOptions,
  ): Promise<DiagnosticQueryResult> {
    let records: unknown[] = [];

    if (this.inMemoryEvents) {
      records = this.inMemoryEvents;
    } else if (this.filePath) {
      if (!existsSync(this.filePath)) {
        throw new DiagnosticQueryError(
          `Log file not found: "${this.filePath}"`,
        );
      }

      let content: string;
      try {
        content = readFileSync(this.filePath, "utf8");
      } catch (err) {
        throw new DiagnosticQueryError(
          `Failed to read log file "${this.filePath}": ${(err as Error).message}`,
          err,
        );
      }

      const trimmed = content.trim();
      if (!trimmed) {
        return { found: false, lookup, warning: "Log file is empty." };
      }

      if (this.filePath.endsWith(".jsonl") || !trimmed.startsWith("[")) {
        // Parse JSON Lines
        const lines = trimmed.split("\n");
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i]?.trim();
          if (!line) continue;
          try {
            records.push(JSON.parse(line));
          } catch (err) {
            throw new DiagnosticQueryError(
              `Malformed JSON line at line ${i + 1} in "${this.filePath}": ${(err as Error).message}`,
              err,
            );
          }
        }
      } else {
        // Parse standard JSON array or object
        try {
          const parsed = JSON.parse(trimmed);
          if (Array.isArray(parsed)) {
            records = parsed;
          } else if (typeof parsed === "object" && parsed !== null) {
            records = [parsed];
          } else {
            throw new Error("Expected JSON object or array of objects.");
          }
        } catch (err) {
          throw new DiagnosticQueryError(
            `Malformed JSON in "${this.filePath}": ${(err as Error).message}`,
            err,
          );
        }
      }
    }

    return buildDiagnosticReport(lookup, records, { limit: options?.limit });
  }
}
