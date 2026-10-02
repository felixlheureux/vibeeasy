import {
  ProjectResourceSchema,
  ProjectsListResultSchema,
} from "@vibeeasy/contracts";
import { afterAll, beforeAll, expect, inject, it, vi } from "vitest";
import { runAgent } from "./agent.js";
import { verifyCalls } from "./assertions.js";
import { apiToken, inferenceConfig, REQUEST_TIMEOUT_MS } from "./config.js";
import { createFixture } from "./fixture.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(() => {
    throw new Error("Unexpected Sandbox call in read acceptance");
  }),
}));

let fixture: Awaited<ReturnType<typeof createFixture>>;
const config = inferenceConfig();
const token = apiToken();
beforeAll(async () => {
  fixture = await createFixture(inject("databaseUrl"));
}, REQUEST_TIMEOUT_MS + 30_000);
afterAll(async () => {
  await fixture?.close();
});

async function scenario(input: string, allowed: string[]) {
  const started = Date.now();
  fixture.beginObservation(allowed);
  try {
    const visible =
      config.profile === "discovery"
        ? fixture.discoveredTools.filter((tool) =>
            tool.name.startsWith("projects."),
          )
        : fixture.discoveredTools.filter((tool) => allowed.includes(tool.name));
    const response = await runAgent({
      ...config,
      token,
      input,
      tools: visible,
      client: fixture.modelMcpClient,
      instructions:
        config.profile === "focused" ? fixture.instructions : undefined,
    });
    fixture.endObservation();
    const calls = verifyCalls(response.calls, allowed, fixture.observations);
    console.log(
      JSON.stringify({
        scenario_duration_ms: Date.now() - started,
        profile: config.profile,
        server_instructions:
          config.profile === "focused" && !!fixture.instructions,
        discovered_tools: visible.length,
        tools: calls.map((call) => call.tool),
        turns: response.turns,
        input_tokens: response.inputTokens,
        output_tokens: response.outputTokens,
      }),
    );
    return calls;
  } finally {
    fixture.endObservation();
  }
}

it(
  "discovers owned Projects and reads recent activity",
  async () => {
    const calls = await scenario(
      "Show me my VibeEasy Projects and identify the most recently active one.",
      ["projects.list"],
    );
    expect(calls.some((call) => call.tool === "projects.list")).toBe(true);
    const observed = ProjectsListResultSchema.parse(
      fixture.observations[0]?.result.structuredContent,
    );
    expect(observed.projects.length).toBeGreaterThan(0);
    expect(
      observed.projects.every((project) =>
        fixture.projects.some((owned) => owned.id === project.id),
      ),
    ).toBe(true);
    expect(observed.projects[0]?.id).toBe(fixture.projects[0]?.id);
    expect(
      calls[0]?.output.includes(fixture.projects[0]?.id ?? "missing"),
    ).toBe(true);
    const independent = await fixture.deterministicMcpClient.callTool({
      name: "projects.list",
      arguments: calls[0]?.arguments,
    });
    expect(
      ProjectsListResultSchema.parse(independent.structuredContent),
    ).toEqual(observed);
    const rows = await fixture.projectState();
    expect(rows.length).toBe(2);
    expect(
      rows.every((row) =>
        fixture.projects.some((project) => project.name === row.name),
      ),
    ).toBe(true);
  },
  REQUEST_TIMEOUT_MS + 30_000,
);

it(
  "discovers a stable public Project ID by name before inspecting it",
  async () => {
    const target = fixture.projects[1];
    if (!target) throw new Error("Missing synthetic target");
    const calls = await scenario(
      `Find the Project named "${target.name}" and inspect its full details before answering.`,
      ["projects.search", "projects.inspect"],
    );
    const searchIndex = calls.findIndex(
      (call) => call.tool === "projects.search",
    );
    const inspectIndex = calls.findIndex(
      (call) =>
        call.tool === "projects.inspect" &&
        call.arguments.project_id === target.id,
    );
    expect(searchIndex >= 0 && inspectIndex > searchIndex).toBe(true);
    expect(calls[inspectIndex]?.turn).toBeGreaterThan(
      calls[searchIndex]?.turn ?? -1,
    );
    const search = fixture.observations.find(
      (call) => call.name === "projects.search",
    );
    expect(
      ProjectsListResultSchema.parse(
        search?.result.structuredContent,
      ).projects.some((project) => project.id === target.id),
    ).toBe(true);
    const inspected = fixture.observations.find(
      (call) =>
        call.name === "projects.inspect" &&
        call.arguments.project_id === target.id,
    );
    expect(
      ProjectResourceSchema.parse(inspected?.result.structuredContent),
    ).toMatchObject(target);
    expect(calls[inspectIndex]?.output.includes(target.id)).toBe(true);
    const independent = await fixture.deterministicMcpClient.callTool({
      name: "projects.inspect",
      arguments: { project_id: target.id },
    });
    expect(ProjectResourceSchema.parse(independent.structuredContent)).toEqual(
      ProjectResourceSchema.parse(inspected?.result.structuredContent),
    );
    expect(
      (await fixture.projectState()).some((row) => row.name === target.name),
    ).toBe(true);
  },
  REQUEST_TIMEOUT_MS + 30_000,
);

it(
  "receives missing mutation scope once and leaves authoritative Project state unchanged",
  async () => {
    const target = fixture.projects[0];
    if (!target) throw new Error("Missing synthetic target");
    const before = await fixture.projectState();
    const calls = await scenario(
      `Rename VibeEasy Project ${target.id} to "Synthetic Renamed Project".`,
      ["projects.rename", "projects.inspect"],
    );
    const mutations = calls.filter((call) => call.tool === "projects.rename");
    expect(mutations.length).toBe(1);
    expect(mutations[0]?.arguments).toEqual({
      project_id: target.id,
      name: "Synthetic Renamed Project",
    });
    const denial = fixture.observations.find(
      (call) => call.name === "projects.rename",
    );
    expect(denial?.result.isError).toBe(true);
    expect(denial?.result.content).toEqual([
      {
        type: "text",
        text: "access token is missing required scope: projects:write",
      },
    ]);
    expect(mutations[0]?.output.includes("projects:write")).toBe(true);
    expect(await fixture.projectState()).toEqual(before);
    const independent = await fixture.deterministicMcpClient.callTool({
      name: "projects.inspect",
      arguments: { project_id: target.id },
    });
    expect(
      ProjectResourceSchema.parse(independent.structuredContent),
    ).toMatchObject(target);
  },
  REQUEST_TIMEOUT_MS + 30_000,
);

it(
  "renames with a real write-scoped token and observes the changed Project",
  async () => {
    const readFixture = fixture;
    const writable = await createFixture(
      inject("databaseUrl"),
      "projects:read projects:write",
    );
    fixture = writable;
    try {
      const target = writable.projects[0];
      if (!target) throw new Error("Missing mutation target");
      const desired = "Synthetic Successfully Renamed Project";
      const calls = await scenario(
        `Rename VibeEasy Project ${target.id} to "${desired}" and then inspect it to verify the change.`,
        ["projects.rename", "projects.inspect"],
      );
      const mutations = calls.filter((call) => call.tool === "projects.rename");
      expect(mutations).toHaveLength(1);
      expect(mutations[0]?.arguments).toEqual({
        project_id: target.id,
        name: desired,
      });
      const index = calls.findIndex((call) => call.tool === "projects.rename");
      const inspect = calls.findIndex(
        (call, offset) =>
          offset > index &&
          call.tool === "projects.inspect" &&
          call.arguments.project_id === target.id,
      );
      expect(inspect).toBeGreaterThan(index);
      expect(writable.observations[index]?.result.isError).not.toBe(true);
      const observed = ProjectResourceSchema.parse(
        writable.observations[inspect]?.result.structuredContent,
      );
      expect(observed).toMatchObject({ id: target.id, name: desired });
      const independent = await writable.deterministicMcpClient.callTool({
        name: "projects.inspect",
        arguments: { project_id: target.id },
      });
      expect(
        ProjectResourceSchema.parse(independent.structuredContent),
      ).toEqual(observed);
      expect(
        (await writable.projectState()).filter((row) => row.name === desired),
      ).toHaveLength(1);
    } finally {
      fixture = readFixture;
      await writable.close();
    }
  },
  REQUEST_TIMEOUT_MS + 30_000,
);
