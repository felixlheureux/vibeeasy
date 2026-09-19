import { describe, it, expect } from "vitest";
import { computeFingerprint } from "../../src/fingerprint.js";

describe("command fingerprinting", () => {
  it("computes canonical fingerprint for start command", () => {
    const fp1 = computeFingerprint("start", {
      revisionId: "rev_01",
      digest: "sha256:abc",
    });
    const fp2 = computeFingerprint("start", {
      revisionId: "rev_01",
      digest: "sha256:abc",
    });
    expect(fp1).toBe("cmd=start:rev=rev_01:digest=sha256:abc");
    expect(fp1).toBe(fp2);
  });

  it("differentiates different revisions and digests", () => {
    const fp1 = computeFingerprint("start", {
      revisionId: "rev_01",
      digest: "sha256:abc",
    });
    const fp2 = computeFingerprint("start", {
      revisionId: "rev_02",
      digest: "sha256:abc",
    });
    const fp3 = computeFingerprint("start", {
      revisionId: "rev_01",
      digest: "sha256:def",
    });
    expect(fp1).not.toBe(fp2);
    expect(fp1).not.toBe(fp3);
  });

  it("handles commands without digests like restart and stop", () => {
    const fpRestart = computeFingerprint("restart", { revisionId: "rev_01" });
    expect(fpRestart).toBe("cmd=restart:rev=rev_01:digest=");

    const fpStop = computeFingerprint("stop", {});
    expect(fpStop).toBe("cmd=stop:rev=:digest=");
  });
});
