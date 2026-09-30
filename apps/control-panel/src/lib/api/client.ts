import type { z } from "zod";

export class HttpFailure extends Error {
  constructor(readonly status: number) {
    super("Request failed");
  }
}

// Task 160 will generalize this transport for product endpoints and canonical errors.
export async function getJson<T>(
  path: string,
  schema: z.ZodType<T>,
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) throw new HttpFailure(response.status);
  return schema.parse(await response.json());
}
