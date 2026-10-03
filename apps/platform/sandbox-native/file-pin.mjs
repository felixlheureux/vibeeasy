// Keep component/file descriptors open while the DO uses the native Files shim.

import crypto from "node:crypto";
import fs from "node:fs";

const [mode, relative, deadline, token] = process.argv.slice(2);
const PROJECT_DIR = "/workspace/project";
const flags =
  fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW;
let parent, file, temporary, inode;
function finish() {
  if (temporary && parent !== undefined) {
    try {
      const path = `/proc/self/fd/${parent}/${temporary}`;
      if (fs.lstatSync(path).ino === inode) fs.unlinkSync(path);
    } catch (error) {
      if (error.code !== "ENOENT") process.exitCode = 70;
    }
  }
  if (file !== undefined) fs.closeSync(file);
  if (parent !== undefined) fs.closeSync(parent);
}
try {
  const parts = relative.split("/");
  if (
    !parts.length ||
    parts.some(
      (p) => !p || p === "." || p === ".." || p === ".git" || p.includes("\0"),
    )
  )
    throw Error("invalid_path");
  parent = fs.openSync(PROJECT_DIR, flags);
  const name = parts.pop();
  for (const part of parts) {
    const path = `/proc/self/fd/${parent}/${part}`;
    if (mode === "write") {
      try {
        fs.mkdirSync(path);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }
    const next = fs.openSync(path, flags);
    fs.closeSync(parent);
    parent = next;
  }
  const destination = `/proc/self/fd/${parent}/${name}`;
  if (mode === "read") {
    file = fs.openSync(
      destination,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
    );
    if (!fs.fstatSync(file).isFile()) throw Error("not_regular");
  } else if (mode === "write") {
    try {
      if (fs.lstatSync(destination).isSymbolicLink()) throw Error("symlink");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    temporary = `.vibeeasy-write-${crypto.randomUUID()}`;
    file = fs.openSync(`/proc/self/fd/${parent}/${temporary}`, "wx", 0o644);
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
      error: error.code === "ENOENT" ? "ENOENT" : "file_pin_failed",
    }) + "\n",
  );
  finish();
  process.exitCode = error.code === "ENOENT" && mode === "read" ? 0 : 70;
}
