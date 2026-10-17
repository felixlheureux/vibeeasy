import { describe, expect, it } from "vitest";
import { normalizeLocations } from "../../semantic/locations.mts";

const range = {
  start: { line: 0, character: 2 },
  end: { line: 0, character: 5 },
};
const inside = { uri: "file:///workspace/project/src/a.ts", range };

describe("semantic location normalization", () => {
  it("preserves multiple definitions and LocationLinks with one-based positions", async () => {
    const result = await normalizeLocations(
      [
        inside,
        {
          targetUri: "file:///workspace/project/src/barrel.ts",
          targetSelectionRange: range,
        },
      ],
      "/workspace/project",
      200,
      async (path: string) => path,
    );
    expect(result).toEqual({
      locations: [
        {
          path: "src/a.ts",
          range: {
            start: { line: 1, character: 3 },
            end: { line: 1, character: 6 },
          },
        },
        {
          path: "src/barrel.ts",
          range: {
            start: { line: 1, character: 3 },
            end: { line: 1, character: 6 },
          },
        },
      ],
      truncated: false,
      external_omitted: 0,
    });
  });

  it("omits dependencies, hostile URIs, and symlinks resolved outside the Project", async () => {
    const result = await normalizeLocations(
      [
        inside,
        { uri: "file:///workspace/project/node_modules/lib/index.d.ts", range },
        { uri: "file:///workspace/project/src/link.ts", range },
        { uri: "https://outside.invalid/source", range },
      ],
      "/workspace/project",
      200,
      async (path: string) =>
        path.includes("link.ts") ? "/private/outside.ts" : path,
    );
    expect(
      result.locations.map((location: { path: string }) => location.path),
    ).toEqual(["src/a.ts"]);
    expect(result.external_omitted).toBe(3);
    expect(JSON.stringify(result)).not.toContain("/private/");
  });

  it("bounds output and reports truncation without a false continuation", async () => {
    const result = await normalizeLocations(
      [inside, inside, inside],
      "/workspace/project",
      2,
      async (path: string) => path,
    );
    expect(result.locations).toHaveLength(2);
    expect(result.truncated).toBe(true);
  });

  it("rejects malformed in-workspace positions rather than claiming completeness", async () => {
    await expect(
      normalizeLocations(
        [
          {
            ...inside,
            range: { start: { line: -1, character: 0 }, end: range.end },
          },
        ],
        "/workspace/project",
        2,
        async (path: string) => path,
      ),
    ).rejects.toThrow("invalid_semantic_range");
    await expect(
      normalizeLocations(
        [
          {
            ...inside,
            range: {
              start: { line: Number.MAX_SAFE_INTEGER, character: 0 },
              end: range.end,
            },
          },
        ],
        "/workspace/project",
        2,
        async (path: string) => path,
      ),
    ).rejects.toThrow("invalid_semantic_range");
  });
});
