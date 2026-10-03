import { describe, expect, it } from "vitest";
import { ContainerCreations } from "../apps/platform/tests/runtime/native-container-events.js";

const image = "vibeeasy-project-sandbox-native:owned";
function event(index: number, name: string, eventImage: string) {
  return Buffer.from(
    `${JSON.stringify({
      Type: "container",
      Action: "create",
      Actor: {
        ID: index.toString(16).padStart(64, "0"),
        Attributes: { name, image: eventImage },
      },
    })}\n`,
  );
}

describe("native Docker creation ownership", () => {
  it("retains early destroyed-main ownership beyond Docker's 256-event history and ignores unrelated proxies", () => {
    const records = new ContainerCreations();
    // The proxy can be created before the main. Neither still-running main
    // lookup nor the final Docker history is required to establish ownership.
    records.append(event(1, "early-proxy", "provider-proxy"));
    records.append(event(2, "early", image));
    for (let index = 3; index < 600; index++)
      records.append(event(index, `unrelated-${index}`, "other-image"));
    records.append(event(600, "late", image));
    records.append(event(601, "late-proxy", "provider-proxy"));
    records.append(event(602, "unrelated-proxy", "provider-proxy"));
    records.finish();
    expect(records.owned(image).map((c) => c.name)).toEqual([
      "early-proxy",
      "early",
      "late",
      "late-proxy",
    ]);
  });

  it("handles split UTF-8/JSON records and duplicate startup replay", () => {
    const records = new ContainerCreations();
    const bytes = event(1, "owned-é", image);
    for (const byte of bytes) records.append(Buffer.from([byte]));
    records.append(bytes);
    records.finish();
    expect(records.owned(image)).toHaveLength(1);
    expect(records.owned(image)[0]?.name).toBe("owned-é");
  });

  it("fails on malformed/incomplete ownership evidence rather than claiming clean teardown", () => {
    expect(() => new ContainerCreations().append(Buffer.from("{}\n"))).toThrow(
      "Invalid",
    );
    const partial = new ContainerCreations();
    partial.append(Buffer.from('{"Actor":'));
    expect(() => partial.finish()).toThrow("Incomplete");
  });

  it("bounds pending lines and retained identities without silently discarding records", () => {
    expect(() =>
      new ContainerCreations().append(Buffer.alloc(16 * 1024 + 1, 120)),
    ).toThrow("bound");
    const records = new ContainerCreations();
    for (let index = 0; index < 2048; index++)
      records.append(event(index, `main-${index}`, image));
    expect(() => records.append(event(2048, "overflow", image))).toThrow(
      "bound",
    );
    expect(records.owned(image)).toHaveLength(2048);
  });
});
