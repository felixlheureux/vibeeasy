import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { constants, zstdCompressSync } from "node:zlib";
import { sourceArchivePolicy as limits } from "@vibeeasy/config/browser";
import { pack, type TarImportCandidate } from "it-tar";
import { describe, expect, it } from "vitest";
import { convertVerifiedSourceArchive } from "../../src/features/projects/source-download/convert.js";
import { SourceDownloadError } from "../../src/features/projects/source-download/errors.js";

const encode = new TextEncoder();
function metadata(bytes: Uint8Array) {
  return {
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}
function compress(tar: Uint8Array, contentSize = true) {
  return new Uint8Array(
    zstdCompressSync(tar, {
      params: { [constants.ZSTD_c_contentSizeFlag]: Number(contentSize) },
    }),
  );
}
async function tar(entries: TarImportCandidate[]) {
  const chunks: Uint8Array[] = [];
  for await (const chunk of pack()(entries)) chunks.push(chunk);
  return new Uint8Array(Buffer.concat(chunks));
}
async function convert(tar: Uint8Array, contentSize = true) {
  const bytes = compress(tar, contentSize);
  return convertVerifiedSourceArchive(bytes, metadata(bytes));
}
function file(name = "source.txt", body = "source") {
  return { header: { name, mode: 0o644 }, body };
}
async function rejects(tar: Uint8Array, code: string) {
  await expect(convert(tar)).rejects.toMatchObject({ code });
}
function checksum(header: Uint8Array) {
  header.fill(32, 148, 156);
  const sum = header.reduce((total, value) => total + value, 0);
  header.set(encode.encode(`${sum.toString(8).padStart(6, "0")}\0 `), 148);
}
function field(
  header: Uint8Array,
  offset: number,
  size: number,
  value: string,
) {
  header.fill(0, offset, offset + size);
  header.set(encode.encode(value), offset);
  checksum(header);
}

describe("verified checkpoint conversion", () => {
  it("independently verifies actual DirectoryBackup source, binaries, PAX paths, modes, links and exclusions", async () => {
    const bytes = new Uint8Array(
      readFileSync(
        new URL(
          "../fixtures/source-download/checkpoint.tar.zst",
          import.meta.url,
        ),
      ),
    );
    const blob = await convertVerifiedSourceArchive(bytes, metadata(bytes));
    expect(blob.type).toBe("application/zip");
    const result = JSON.parse(
      execFileSync(
        "python3",
        [
          "-c",
          `import io,json,zipfile,sys,base64
with zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())) as z:
 print(json.dumps({i.filename:{"bytes":base64.b64encode(z.read(i)).decode(),"mode":i.external_attr>>16,"platform":i.create_system} for i in z.infolist()}))`,
        ],
        { input: Buffer.from(await blob.arrayBuffer()), encoding: "utf8" },
      ),
    );
    expect(Object.keys(result).sort()).toEqual(
      [
        ".env.example",
        ".gitignore",
        "link",
        "nested/",
        "nested/asset.bin",
        `nested/${"long-".repeat(26)}.txt`,
        "nested/source.txt",
        "run.sh",
      ].sort(),
    );
    expect(result["nested/source.txt"]).toMatchObject({
      bytes: Buffer.from("source\n").toString("base64"),
      mode: 0o100644,
      platform: 3,
    });
    expect(result["nested/asset.bin"].bytes).toBe(
      Buffer.from([0, 255, 1, 128]).toString("base64"),
    );
    expect(result["run.sh"]).toMatchObject({ mode: 0o100755, platform: 3 });
    expect(result.link).toMatchObject({
      bytes: Buffer.from("nested/source.txt").toString("base64"),
      mode: 0o120777,
      platform: 3,
    });
    expect(result[".env.example"].bytes).toBe(
      Buffer.from("hidden\n").toString("base64"),
    );
    expect(result[`nested/${"long-".repeat(26)}.txt`].bytes).toBe(
      Buffer.from("long").toString("base64"),
    );
  });

  it("checks metadata and exact compressed length/digest before archive processing", async () => {
    const bytes = compress(await tar([file()]));
    await expect(
      convertVerifiedSourceArchive(bytes, {
        ...metadata(bytes),
        sha256: "0".repeat(64),
      }),
    ).rejects.toMatchObject({ code: "integrity" });
    for (const size of [0, -1, 1.5, bytes.length - 1, bytes.length + 1])
      await expect(
        convertVerifiedSourceArchive(bytes, { ...metadata(bytes), size }),
      ).rejects.toMatchObject({ code: "integrity" });
    await expect(
      convertVerifiedSourceArchive(bytes, {
        ...metadata(bytes),
        size: limits.maxSourceArchiveBytes + 1,
      }),
    ).rejects.toMatchObject({ code: "limit" });
  });

  it.each([
    "/absolute",
    "../outside",
    "nested/../../outside",
    "a/../source",
    "a\\b",
    "C:drive",
    "a//b",
    "a/./b",
    "CON.txt",
    "trailing.",
    "trailing ",
    "control\nname",
  ])("rejects unsafe portable filename %s", async (name) => {
    await rejects(await tar([file(name)]), "unsafe_archive");
  });

  it.each([
    [file("source"), file("source")],
    [file("Source"), file("source")],
    [file("é"), file("e\u0301")],
    [file("root"), file("root/child")],
    [file("Root/one"), file("root/two")],
    [file("ROOT"), file("root/child")],
  ])("rejects duplicate, portable and tree collisions", async (...entries) => {
    await rejects(await tar(entries), "unsafe_archive");
  });

  it.each([
    "/outside",
    "../outside",
    "a/../../outside",
    ".git/config",
    "C:drive",
    "a\\b",
  ])("rejects unsafe symlink target %s", async (linkname) => {
    await rejects(
      await tar([
        { header: { name: "link", type: "symlink", linkname, mode: 0o777 } },
      ]),
      "unsafe_archive",
    );
  });

  it("rejects link descendants, link chains/dangling links, hardlinks and special files explicitly", async () => {
    const link = (name: string, linkname: string): TarImportCandidate => ({
      header: { name, type: "symlink", linkname, mode: 0o777 },
    });
    await rejects(
      await tar([link("link", "source"), file("source"), file("link/child")]),
      "unsafe_archive",
    );
    await rejects(
      await tar([link("one", "two"), link("two", "source"), file("source")]),
      "unsupported_archive",
    );
    await rejects(await tar([link("link", "missing")]), "unsupported_archive");
    for (const type of [
      "link",
      "fifo",
      "character-device",
      "block-device",
    ] as const)
      await rejects(
        await tar([
          {
            header: { name: "special", type, linkname: "source", mode: 0o644 },
          },
          file("source"),
        ]),
        "unsupported_archive",
      );
    await rejects(
      await tar([{ ...file(), header: { name: "privileged", mode: 0o4755 } }]),
      "unsupported_archive",
    );
  });

  it("rejects corrupt zstd, oversized advertised windows/content and trailing frames", async () => {
    const bytes = compress(await tar([file()]));
    for (const bad of [
      new Uint8Array([1, 2, 3]),
      bytes.slice(0, -1),
      new Uint8Array([...bytes, ...bytes]),
    ])
      await expect(
        convertVerifiedSourceArchive(bad, metadata(bad)),
      ).rejects.toBeInstanceOf(SourceDownloadError);
    const window = new Uint8Array([0x28, 0xb5, 0x2f, 0xfd, 0, 0xf8, 1, 0, 0]);
    await expect(
      convertVerifiedSourceArchive(window, metadata(window)),
    ).rejects.toMatchObject({ code: "limit" });
    const bomb = new Uint8Array(limits.maxExpandedSourceArchiveBytes + 512);
    await expect(convert(bomb)).rejects.toMatchObject({ code: "limit" });
    // No content size: expansion is also checked as blocks are emitted.
    await expect(convert(bomb, false)).rejects.toMatchObject({ code: "limit" });
  });

  it("bounds entry bytes and every raw TAR entry including recovery/extension records", async () => {
    await rejects(
      await tar([
        file("large", "x".repeat(limits.maxSourceArchiveEntryBytes + 1)),
      ]),
      "limit",
    );
    await rejects(
      await tar(
        Array.from({ length: limits.maxSourceArchiveEntries + 1 }, (_, i) =>
          file(`.git/${i}`, ""),
        ),
      ),
      "limit",
    );
  });

  it("rejects truncated TAR, absent end markers, checksum/padding corruption and invalid UTF-8", async () => {
    const original = await tar([file()]);
    await rejects(original.slice(0, 100), "invalid_archive");
    await rejects(original.slice(0, 1024), "invalid_archive");
    const checksumBad = original.slice();
    checksumBad[0] = 88;
    await rejects(checksumBad, "invalid_archive");
    const paddingBad = original.slice();
    paddingBad[600] = 88;
    await rejects(paddingBad, "invalid_archive");
    const utf = original.slice();
    utf[0] = 255;
    checksum(utf.subarray(0, 512));
    await rejects(utf, "invalid_archive");
    const badSize = original.slice();
    field(badSize.subarray(0, 512), 124, 12, "00000000009");
    await rejects(badSize, "invalid_archive");
  });

  it("rejects malformed/unknown PAX without looping or losing source", async () => {
    const raw = await tar([file("pax", "0 path=outside\n")]);
    raw[156] = 120;
    checksum(raw.subarray(0, 512));
    await rejects(raw, "invalid_archive");
    const unknown = await tar([file("pax", "22 GNU.sparse.size=1\n")]);
    unknown[156] = 120;
    checksum(unknown.subarray(0, 512));
    await expect(convert(unknown)).rejects.toBeInstanceOf(SourceDownloadError);
  });
  it("preserves a contained parent-relative link, GNU long path and ordinary hidden source", async () => {
    const archive = await tar([
      file("source"),
      file(".gitignore", ".cache/"),
      file(".env", "committed-by-owner"),
      file("nested/" + "long-".repeat(25) + ".txt"),
      { header: { name: "nested/link", type: "symlink", mode: 0o777, linkname: "../source" } },
      file(".git/config", "recovery-only"),
    ]);
    expect((await convert(archive)).size).toBeGreaterThan(0);
  });

  it("bounds extended path bytes and implicit tree nodes as well as TAR entry count", async () => {
    await rejects(await tar([file("x".repeat(limits.maxSourceArchivePathBytes + 1))]), "limit");
    await rejects(await tar(Array.from({ length: 3000 }, (_, i) => file(`implicit-${i}/child`, ""))), "limit");
  });

  it("rejects files hidden after an end marker and unfinished extended headers", async () => {
    const archive = await tar([file()]);
    const later = await tar([file("hidden-after-end")]);
    await rejects(new Uint8Array([...archive, ...later]), "invalid_archive");
    const unfinished = await tar([file("metadata", "path")]);
    unfinished[156] = 76;
    field(unfinished.subarray(0, 512), 124, 12, "00000000005");
    unfinished[516] = 0;
    await rejects(unfinished, "invalid_archive");
  });

});
