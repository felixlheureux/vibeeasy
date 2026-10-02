import {
  ProjectResourceSchema,
  ProjectsListResultSchema,
} from "@vibeeasy/contracts";
import { afterAll, expect, inject, it, vi } from "vitest";
import { createFixture } from "../../../../tests/llm-mcp/fixture.js";
import { verifyAccount } from "../../../../tests/llm-mcp/oauth-host.js";

vi.mock("@cloudflare/sandbox", () => ({
  Sandbox: class {},
  ContainerProxy: class {},
  getSandbox: vi.fn(() => {
    throw new Error("Unexpected provider access");
  }),
}));

let fixture: Awaited<ReturnType<typeof createFixture>> | undefined;
afterAll(async () => {
  await fixture?.close();
});

it("local LLM fixture uses real Auth-issued OAuth over HTTP and observes denied writes without changing Project state", async () => {
  fixture = await createFixture(inject("databaseUrl"));
  const target = fixture.projects[0];
  if (!target) throw new Error("Fixture Project missing");
  const before = await fixture.projectState();
  const search = await fixture.deterministicMcpClient.callTool({
    name: "projects.search",
    arguments: { query: target.name },
  });
  expect(
    ProjectsListResultSchema.parse(search.structuredContent).projects.map(
      (project) => project.id,
    ),
  ).toEqual([target.id]);
  const inspected = await fixture.deterministicMcpClient.callTool({
    name: "projects.inspect",
    arguments: { project_id: target.id },
  });
  expect(
    ProjectResourceSchema.parse(inspected.structuredContent),
  ).toMatchObject(target);
  fixture.beginObservation(["projects.list", "projects.rename"]);
  const list = await fixture.deterministicMcpClient.callTool({
    name: "projects.list",
    arguments: {},
  });
  expect(list.isError).not.toBe(true);
  const listed = ProjectsListResultSchema.parse(list.structuredContent);
  await verifyAccount(inject("databaseUrl"), fixture.acceptanceEmail, [listed]);
  await expect(
    verifyAccount(inject("databaseUrl"), "other@example.invalid", [listed]),
  ).rejects.toThrow("Independent account verification failed");
  await expect(
    verifyAccount(inject("databaseUrl"), fixture.acceptanceEmail, [
      {
        ...listed,
        projects: listed.projects.map((project) => ({
          ...project,
          name: "Wrong name",
        })),
      },
    ]),
  ).rejects.toThrow("Independent account verification failed");

  expect(fixture.observations[0]?.result.structuredContent).toEqual(
    list.structuredContent,
  );
  const denied = await fixture.deterministicMcpClient.callTool({
    name: "projects.rename",
    arguments: { project_id: target.id, name: "Denied rename" },
  });
  fixture.endObservation();
  expect(denied.isError).toBe(true);
  expect(fixture.observations[1]?.result).toMatchObject(denied);
  expect(denied.content).toEqual([
    {
      type: "text",
      text: "access token is missing required scope: projects:write",
    },
  ]);
  expect(await fixture.projectState()).toEqual(before);
  fixture.beginObservation(["projects.list"]);
  await expect(
    fixture.deterministicMcpClient.callTool({
      name: "projects.rename",
      arguments: { project_id: target.id, name: "Disallowed" },
    }),
  ).rejects.toThrow();
  expect(() => fixture?.endObservation()).toThrow("allowed tools");
  expect(await fixture.projectState()).toEqual(before);
  await fixture.close();
  await fixture.close(); // owned cleanup is idempotent
  expect(
    await fetch(fixture.mcpUrl).then(
      () => false,
      () => true,
    ),
  ).toBe(true);
}, 30_000);
