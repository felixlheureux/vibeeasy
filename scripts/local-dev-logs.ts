import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";
import { dashboardDevelopmentProfile } from "@vibeeasy/config";
import { databaseLogs } from "./local-db.ts";
import {
  cleanTerminal,
  displayLabel,
  newestRun,
  parseTailOptions,
  runIsActive,
  type ServiceId,
  serviceId,
  serviceSelection,
} from "./local-dev-services.ts";

const usage =
  "logs [all|dashboard|api|auth|db] [--mode local|cloud] [--tail 1..500] [--no-follow] [--plain]";

async function main(argv: string[]): Promise<void> {
  if (argv.includes("--help")) {
    console.log(usage);
    return;
  }
  let source = "all";
  let mode: "local" | "cloud" = "local";
  const options: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--mode") {
      const value = argv[++i];
      if (value !== "local" && value !== "cloud")
        throw new Error("--mode must be local or cloud");
      mode = value;
    } else if (arg?.startsWith("--")) {
      options.push(arg);
      if (arg === "--tail") options.push(argv[++i] ?? "");
    } else if (source === "all" && arg) source = arg;
    else throw new Error(`Unexpected argument ${arg}`);
  }
  const parsed = parseTailOptions(options);
  const requested =
    source === "all"
      ? [...serviceSelection(undefined, mode)]
      : [serviceId(source)];
  for (const id of requested) serviceSelection(id, mode);
  if (requested.length === 1 && requested[0] === "db") {
    await databaseLogs(options);
    return;
  }
  const run = newestRun(mode);
  if (!run)
    throw new Error(
      `No ${mode} log run exists; start pnpm dev${mode === "cloud" ? ":dashboard:cloud" : ""}`,
    );
  console.log(
    `Mode: ${mode}; dashboard URL: ${dashboardDevelopmentProfile(mode).dashboardUrl}`,
  );
  console.log(
    `Selected ${runIsActive(run) ? "active" : "stopped"} local log run: ${run}`,
  );
  const files = requested.filter((id) => id !== "db") as ServiceId[];
  if (source !== "all" && !existsSync(resolve(run, `${files[0]}.log`)))
    throw new Error(`${files[0]} has no output in this run`);
  const children = files
    .filter((id) => existsSync(resolve(run, `${id}.log`)))
    .map((id) => {
      const child = spawn(
        "tail",
        [
          "-n",
          String(parsed.tail),
          ...(parsed.follow ? ["-F"] : []),
          resolve(run, `${id}.log`),
        ],
        { stdio: ["ignore", "pipe", "pipe"] },
      );
      for (const [stream, destination] of [
        [child.stdout, process.stdout],
        [child.stderr, process.stderr],
      ] as const) {
        const decoder = new StringDecoder("utf8");
        let pending = "";
        const emit = (line: string) =>
          destination.write(
            `${line.replace(/^\[[A-Z]+\]/, displayLabel(id, destination, parsed.plain))}\n`,
          );
        stream?.on("data", (chunk: Buffer) => {
          pending += cleanTerminal(decoder.write(chunk));
          let index = pending.indexOf("\n");
          while (index !== -1) {
            emit(pending.slice(0, index));
            pending = pending.slice(index + 1);
            index = pending.indexOf("\n");
          }
        });
        stream?.once("end", () => {
          pending += cleanTerminal(decoder.end());
          if (pending) emit(pending);
        });
      }
      return child;
    });
  if (files.length && !children.length && source === "all")
    console.error("No application output files exist in this run");
  const stop = () => {
    for (const child of children) child.kill("SIGTERM");
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    if (source === "all" && mode === "local") {
      await Promise.all([
        databaseLogs(options).catch((error) =>
          console.error(
            `DB unavailable: ${error instanceof Error ? error.message : error}`,
          ),
        ),
        ...children.map(
          (child) =>
            new Promise<void>((done) => child.once("close", () => done())),
        ),
      ]);
    } else
      await Promise.all(
        children.map(
          (child) =>
            new Promise<void>((done, fail) => {
              child.once("error", fail);
              child.once("close", (code) =>
                code ? fail(new Error(`tail exited ${code}`)) : done(),
              );
            }),
        ),
      );
  } finally {
    stop();
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
