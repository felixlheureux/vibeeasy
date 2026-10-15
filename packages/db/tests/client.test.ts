import { describe, expect, it } from "vitest";
import { resolveConnectionString } from "../src/index.js";

describe("PostgreSQL binding", () => {
  it("resolves connection string across supported input shapes", () => {
    expect(resolveConnectionString("postgres://user:pass@host/db")).toBe(
      "postgres://user:pass@host/db",
    );
    expect(
      resolveConnectionString({
        connectionString: "postgres://user:pass@host/db",
      }),
    ).toBe("postgres://user:pass@host/db");
    expect(
      resolveConnectionString({
        HYPERDRIVE: { connectionString: "postgres://user:pass@host/db" },
      }),
    ).toBe("postgres://user:pass@host/db");
  });
});
