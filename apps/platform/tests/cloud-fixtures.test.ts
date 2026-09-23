import { describe, expect, it, vi } from "vitest";
import {
  type CloudResourceOwnership,
  cleanupCloudResources,
} from "../../../tests/cloud/fixtures.js";

function resources(order: string[]): CloudResourceOwnership {
  const step = (name: string) =>
    vi.fn(async () => {
      order.push(name);
    });
  return {
    browser: { close: step("browser") },
    client: { close: step("client") },
    cloudflare: { cleanup: step("compute") },
    github: { delete: step("github") },
    postgres: { cleanup: step("rows"), close: step("database") },
    appId: "app-internal",
    workspaceId: "workspace-internal",
    userEmail: "fixture@example.invalid",
  };
}

describe("cloud fixture ownership", () => {
  it("cleans resources in dependency order after partial setup", async () => {
    const order: string[] = [];
    const owned = resources(order);
    owned.client = undefined;
    owned.github = undefined;
    await cleanupCloudResources(owned);
    expect(order).toEqual(["browser", "compute", "rows", "database"]);
  });

  it("reports cleanup failure without erasing the primary failure", async () => {
    const owned = resources([]);
    owned.cloudflare.cleanup = vi.fn(async () => {
      throw new Error("compute cleanup failed");
    });
    const primary = new Error("product failed");
    const rejected = cleanupCloudResources(owned, primary);
    await expect(rejected).rejects.toBeInstanceOf(AggregateError);
    await expect(rejected).rejects.toMatchObject({
      errors: [
        primary,
        expect.objectContaining({ message: "compute cleanup failed" }),
      ],
    });
  });
});
