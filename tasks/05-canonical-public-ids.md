# Task 05 — Canonical Public IDs

## Goal

Make public resource IDs canonical everywhere by enforcing canonical Crockford encoding in the shared parser.

## Files in scope

- `packages/protocol/src/ids.ts`
- `packages/protocol/test/ids.test.ts`

## Problem

`decodeId()` accepts Crockford aliases such as:

```text
o → 0
i → 1
l → 1
```

That is useful for decoding, but `parseId()` currently accepts those aliases as valid public IDs.

Different surfaces should not disagree about whether an alias encoding is valid.

## Required change

After `parseId()`:

1. validates the prefix
2. decodes the body
3. validates UUIDv7

re-encode the UUID and require the resulting prefixed public ID to equal the original input exactly.

Conceptually:

```ts
const canonical = `${prefix[type]}${encodeId(uuid)}`;
if (canonical !== value) {
  throw new Error("Resource ID must use canonical encoding");
}
```

Do not duplicate this check in REST, MCP, or dispatch.

## Tests

Add tests proving:

- canonical IDs round-trip
- wrong prefixes are rejected
- alias encodings containing `o`, `i`, or `l` are rejected by `parseId()`
- overflow/malformed input remains rejected

## Verification

Run:

```bash
corepack pnpm --filter @vibeeasy/protocol test
corepack pnpm --filter @vibeeasy/protocol typecheck
corepack pnpm check
```

## Non-goals

- Do not change public ID prefixes.
- Do not create a new encoding format.
- Do not change UUIDv7 generation.
