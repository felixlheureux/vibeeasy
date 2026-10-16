// Immutable image entry point. setpriv has already removed privilege before
// this module reads any customer-controlled arguments or environment.
import { spawn } from "node:child_process";
import fs from "node:fs";

const chunks = [];
let length = 0;
for await (const chunk of process.stdin) {
  length += chunk.length;
  if (length > 1_048_576) throw Error("guest_launch_input_too_large");
  chunks.push(chunk);
}
const input = JSON.parse(Buffer.concat(chunks, length).toString("utf8"));
const child = spawn(input.argv[0], input.argv.slice(1), {
  cwd: input.cwd,
  env: input.env,
  stdio: ["ignore", "inherit", "inherit"],
});
child.once("spawn", () => {
  fs.writeSync(3, JSON.stringify({ kind: "launched" }));
  fs.closeSync(3);
});
child.once("error", (error) => {
  fs.writeSync(
    3,
    JSON.stringify({ kind: "not_started", cause: error.code ?? error.message }),
  );
  fs.closeSync(3);
  process.exitCode = 127;
});
child.once("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exitCode = code ?? 127;
});
