// Keep component/file descriptors open while the DO uses the native Files shim.

import crypto from "node:crypto";
import fs from "node:fs";
import { GUEST_GID, GUEST_UID } from "./guest-identity.mts";
import { errorCode } from "./native-types.mts";

const [mode, relative, deadline, token, maxBytes] = process.argv.slice(2);
const PROJECT_DIR = "/workspace/project";
const flags =
  fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
let parent: number | undefined, file: number | undefined;
let temporary: string | undefined,
  inode: number | undefined,
  original: string | undefined;
const fingerprint = (stat: import("node:fs").BigIntStats) =>
  `${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}:${stat.nlink}`;
function finish() {
  if (temporary && parent !== undefined) {
    try {
      const path = `/proc/self/fd/${parent}/${temporary}`;
      if (fs.lstatSync(path).ino === inode) fs.unlinkSync(path);
    } catch (error) {
      if (errorCode(error) !== "ENOENT") process.exitCode = 70;
    }
  }
  if (mode === "verification" && file !== undefined && original !== undefined) {
    if (fingerprint(fs.fstatSync(file, { bigint: true })) !== original)
      process.exitCode = 70;
  }
  if (file !== undefined) fs.closeSync(file);
  if (parent !== undefined) fs.closeSync(parent);
}
try {
  if (relative === undefined || deadline === undefined || token === undefined)
    throw Error("invalid_input");
  const parts = relative.split("/");
  if (
    !parts.length ||
    parts.some(
      (p) => !p || p === "." || p === ".." || p === ".git" || p.includes("\0"),
    )
  )
    throw Error("invalid_path");
  parent = fs.openSync(
    mode === "verification" ? "/workspace" : PROJECT_DIR,
    flags,
  );
  if (mode === "verification") {
    for (const part of [".vibeeasy", "verification"]) {
      const next = fs.openSync(`/proc/self/fd/${parent}/${part}`, flags);
      fs.closeSync(parent);
      parent = next;
    }
  }
  const name = parts.pop();
  for (const part of parts) {
    const path = `/proc/self/fd/${parent}/${part}`;
    if (mode === "write") {
      try {
        fs.mkdirSync(path);
      } catch (error) {
        if (errorCode(error) !== "EEXIST") throw error;
      }
    }
    const next = fs.openSync(path, flags);
    if (mode === "write") fs.fchownSync(next, GUEST_UID, GUEST_GID);
    fs.closeSync(parent);
    parent = next;
  }
  if (mode === "write") fs.fchownSync(parent, GUEST_UID, GUEST_GID);
  if (!name) throw Error("invalid_path");
  const destination = `/proc/self/fd/${parent}/${name}`;
  if (mode === "read" || mode === "verification") {
    file = fs.openSync(
      destination,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
    );
    const stat = fs.fstatSync(file, { bigint: true });
    if (!stat.isFile()) throw Error("not_regular");
    if (mode === "verification") {
      if (
        stat.nlink !== 1n ||
        !Number.isSafeInteger(Number(maxBytes)) ||
        Number(maxBytes) < 1 ||
        stat.size > BigInt(maxBytes ?? "0")
      )
        throw Error("invalid_image_file");
      original = fingerprint(stat);
    }
  } else if (mode === "write") {
    try {
      if (fs.lstatSync(destination).isSymbolicLink()) throw Error("symlink");
    } catch (error) {
      if (errorCode(error) !== "ENOENT") throw error;
    }
    temporary = `.vibeeasy-write-${crypto.randomUUID()}`;
    file = fs.openSync(`/proc/self/fd/${parent}/${temporary}`, "wx", 0o644);
    fs.fchownSync(file, GUEST_UID, GUEST_GID);
    inode = fs.fstatSync(file).ino;
  } else throw Error("invalid_mode");
  process.stdout.write(
    JSON.stringify({
      token,
      pid: process.pid,
      path: `/proc/${process.pid}/fd/${file}`,
      parent: `/proc/${process.pid}/fd/${parent}`,
      name,
      temporary,
    }) + "\n",
  );
  const timer = setTimeout(
    () => {
      finish();
      process.exit(70);
    },
    Math.max(1, Number(deadline) - Date.now()),
  );
  process.stdin.resume();
  process.stdin.once("end", () => {
    clearTimeout(timer);
    finish();
  });
  process.once("SIGTERM", () => {
    clearTimeout(timer);
    finish();
    process.exit(70);
  });
} catch (error) {
  process.stdout.write(
    JSON.stringify({
      error: errorCode(error) === "ENOENT" ? "ENOENT" : "file_pin_failed",
    }) + "\n",
  );
  finish();
  process.exitCode = errorCode(error) === "ENOENT" && mode !== "write" ? 0 : 70;
}
