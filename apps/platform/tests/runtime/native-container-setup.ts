import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import type { TestProject } from "vitest/node";
import {
  ContainerCreations,
  type Creation,
} from "./native-container-events.js";

declare module "vitest" {
  export interface ProvidedContext {
    nativeImage: string;
  }
}

const DOCKER_OPERATION_TIMEOUT_MS = 20_000;
const OBSERVER_SHUTDOWN_GRACE_MS = 5_000;

function docker(args: string[]): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    timeout: DOCKER_OPERATION_TIMEOUT_MS,
    maxBuffer: 1024 * 1024,
  });
}

export function nativeDockerHost(): string {
  // Match the CLI engine used for image preparation and owned cleanup. Direct
  // Miniflare otherwise defaults to /var/run/docker.sock even with rootless
  // selected. Docker's explicit context takes precedence over DOCKER_HOST.
  const endpoint =
    (!process.env.DOCKER_CONTEXT && process.env.DOCKER_HOST) ||
    docker([
      "context",
      "inspect",
      "--format",
      "{{.Endpoints.docker.Host}}",
    ]).trim();
  const address = new URL(endpoint);
  if (address.protocol !== "unix:" || address.hostname)
    throw new Error("Native fixtures require a local Unix Docker socket");
  return endpoint;
}

export function prepareNativeImage(
  base = "vibeeasy-project-sandbox-native:local",
): string {
  // Upstream marks ordinary ingress sockets too, hanging workerd's /ca and
  // /egress requests. Use the same pin with transparent-only socket matching.
  const egressImage =
    process.env.MINIFLARE_CONTAINER_EGRESS_IMAGE ??
    "vibeeasy-native-egress:local";
  docker(["image", "inspect", egressImage]);
  process.env.MINIFLARE_CONTAINER_EGRESS_IMAGE = egressImage;
  docker(["image", "inspect", base]);
  const image = `vibeeasy-project-sandbox-native:${randomUUID()}`;
  docker(["tag", base, image]);
  return image;
}

async function observeCreations(image: string) {
  const records = new ContainerCreations();
  const markerName = `e2e-${randomBytes(6).toString("hex")}-event-observer`;
  const observer = spawn(
    "docker",
    [
      "events",
      "--since",
      String(Math.floor(Date.now() / 1000)),
      "--filter",
      "type=container",
      "--filter",
      "event=create",
      "--format",
      "{{json .}}",
    ],
    { stdio: ["ignore", "pipe", "ignore"] },
  );
  let failure: unknown;
  let stopping = false;
  let marker: string | undefined;
  let ready!: () => void;
  let rejectReady!: (error: unknown) => void;
  const readiness = new Promise<void>((resolve, reject) => {
    ready = resolve;
    rejectReady = reject;
  });
  // Attach rejection handling before a synchronous Docker call can fail.
  void readiness.catch(() => {});
  const fail = (error: unknown) => {
    failure ??= error;
    rejectReady(error);
    observer.kill("SIGTERM");
  };
  observer.on("error", fail);
  observer.stdout.on("data", (chunk: Buffer) => {
    if (failure) return;
    try {
      for (const creation of records.append(chunk))
        if (
          creation.id === marker &&
          creation.name === markerName &&
          creation.image === image
        )
          ready();
    } catch (error) {
      fail(error);
    }
  });
  const closed = new Promise<void>((resolve) => {
    observer.on("close", () => {
      if (!stopping) fail(new Error("Native Docker event observer exited"));
      resolve();
    });
  });
  const stop = async () => {
    stopping = true;
    observer.kill("SIGTERM");
    const timer = setTimeout(
      () => observer.kill("SIGKILL"),
      OBSERVER_SHUTDOWN_GRACE_MS,
    );
    try {
      await closed;
      records.finish();
      if (failure) throw failure;
    } finally {
      clearTimeout(timer);
    }
  };
  const timer = setTimeout(
    () => fail(new Error("Native Docker event observer not ready")),
    DOCKER_OPERATION_TIMEOUT_MS,
  );
  try {
    // An observed owned creation proves subscription readiness. No container
    // process starts; --since only covers the short subscription startup race.
    marker = docker([
      "create",
      "--name",
      markerName,
      image,
      "/bin/true",
    ]).trim();
    await readiness;
    removeCreation({ id: marker, name: markerName, image });
    marker = undefined;
    return { records, stop };
  } catch (error) {
    const errors = [error];
    try {
      await stop();
    } catch (cleanup) {
      errors.push(cleanup);
    }
    // Include any recorded marker if Docker created it but its CLI response
    // was lost. Only this unique run image can establish fixture ownership.
    for (const creation of records.owned(image)) {
      try {
        removeCreation(creation);
      } catch (cleanup) {
        errors.push(cleanup);
      }
    }
    throw new AggregateError(errors, "Native Docker observer startup failed");
  } finally {
    clearTimeout(timer);
  }
}

function removeCreation(creation: Creation) {
  const inspected = docker([
    "container",
    "ls",
    "-a",
    "--no-trunc",
    "--filter",
    `id=${creation.id}`,
    "--format",
    "{{.ID}}",
  ]);
  if (!inspected.trim()) return;
  const [current] = JSON.parse(docker(["container", "inspect", creation.id]));
  if (
    current.Id !== creation.id ||
    current.Name !== `/${creation.name}` ||
    current.Config.Image !== creation.image
  )
    throw new Error("Native test cleanup ownership changed");
  docker(["container", "rm", "-f", creation.id]);
}

export default async function setup(project: TestProject) {
  const image = project.config.provide.nativeImage;
  if (
    typeof image !== "string" ||
    !/^vibeeasy-project-sandbox-native:[0-9a-f-]{36}$/.test(image)
  )
    throw new Error("Missing owned native test image");
  console.info(
    "Native fixture image",
    docker(["image", "inspect", image, "--format", "{{.Id}}"]).trim(),
  );
  let observer: Awaited<ReturnType<typeof observeCreations>>;
  try {
    observer = await observeCreations(image);
  } catch (error) {
    try {
      docker(["image", "rm", image]);
    } catch (cleanup) {
      throw new AggregateError(
        [error, cleanup],
        "Native fixture startup cleanup failed",
      );
    }
    throw error;
  }
  return async () => {
    // Native destroy removes the main container, but this Miniflare release
    // leaves its egress sidecar running. Creation events retain stable IDs even
    // after the main disappears; a unique image tag establishes run ownership.
    const errors: unknown[] = [];
    try {
      await observer.stop();
    } catch (error) {
      errors.push(error);
    }
    const owned = observer.records.owned(image);
    for (const creation of owned) {
      try {
        removeCreation(creation);
      } catch (error) {
        errors.push(error);
      }
    }
    try {
      docker(["image", "rm", image]);
    } catch (error) {
      errors.push(error);
    }
    if (errors.length)
      throw new AggregateError(errors, "Owned native test cleanup failed");
    for (const creation of owned) {
      if (
        docker([
          "container",
          "ls",
          "-a",
          "--filter",
          `id=${creation.id}`,
          "--format",
          "{{.ID}}",
        ]).trim()
      )
        throw new Error("Owned native Docker resource survived cleanup");
    }
    console.info(
      `Native fixture cleanup verified: ${owned.length} owned creations, zero residue`,
    );
  };
}
