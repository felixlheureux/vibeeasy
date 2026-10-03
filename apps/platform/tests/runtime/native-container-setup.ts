import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { TestProject } from "vitest/node";

function docker(args: string[]): string {
  return execFileSync("docker", args, {
    encoding: "utf8",
    timeout: 20_000,
    maxBuffer: 1024 * 1024,
  });
}

export function prepareNativeImage(): string {
  const base = "vibeeasy-project-sandbox-native:local";
  docker(["image", "inspect", base]);
  const image = `vibeeasy-project-sandbox-native:${randomUUID()}`;
  docker(["tag", base, image]);
  return image;
}

type Creation = { id: string; name: string; image: string };

export default function setup(project: TestProject) {
  const image = project.config.provide.nativeImage;
  if (
    typeof image !== "string" ||
    !/^vibeeasy-project-sandbox-native:[0-9a-f-]{36}$/.test(image)
  )
    throw new Error("Missing owned native test image");
  const since = Math.floor(Date.now() / 1000);
  return () => {
    // Native destroy removes the main container, but this Miniflare release
    // leaves its egress sidecar running. Creation events retain stable IDs even
    // after the main disappears; a unique image tag establishes run ownership.
    const raw = docker([
      "events",
      "--since",
      String(since),
      "--until",
      String(Math.ceil(Date.now() / 1000)),
      "--filter",
      "type=container",
      "--filter",
      "event=create",
      "--format",
      "{{json .}}",
    ]);
    const creations: Creation[] = raw
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const event = JSON.parse(line);
        return {
          id: event.Actor.ID,
          name: event.Actor.Attributes.name,
          image: event.Actor.Attributes.image,
        };
      });
    const mains = creations.filter((creation) => creation.image === image);
    const owned = creations.filter(
      (creation) =>
        creation.image === image ||
        mains.some((main) => creation.name === `${main.name}-proxy`),
    );
    const errors: unknown[] = [];
    for (const creation of owned) {
      try {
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
        if (!inspected.trim()) continue;
        const [current] = JSON.parse(
          docker(["container", "inspect", creation.id]),
        );
        if (
          current.Id !== creation.id ||
          current.Name !== `/${creation.name}` ||
          current.Config.Image !== creation.image
        )
          throw new Error("Native test cleanup ownership changed");
        docker(["container", "rm", "-f", creation.id]);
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
  };
}
