import { expect, it, vi } from "vitest";
import { retainNativeResponse } from "./native-http-response.js";

it("retains the request fence after headers and bytes until the application stream finishes", async () => {
  let producer!: ReadableStreamDefaultController<Uint8Array>;
  const release = vi.fn();
  const response = retainNativeResponse(
    new Response(
      new ReadableStream({
        start(controller) {
          producer = controller;
        },
      }),
    ),
    release,
  );
  if (!response.body) throw new Error("response stream missing");
  const reader = response.body.getReader();
  producer.enqueue(new Uint8Array([1]));
  expect(await reader.read()).toEqual({
    done: false,
    value: new Uint8Array([1]),
  });
  expect(release).not.toHaveBeenCalled();
  producer.close();
  expect(await reader.read()).toMatchObject({ done: true });
  expect(release).toHaveBeenCalledOnce();
});

it.each(["cancel", "error"])(
  "releases the fence once on stream %s",
  async (ending) => {
    let producer!: ReadableStreamDefaultController<Uint8Array>;
    const release = vi.fn();
    const response = retainNativeResponse(
      new Response(
        new ReadableStream({
          start(controller) {
            producer = controller;
          },
        }),
      ),
      release,
    );
    if (!response.body) throw new Error("response stream missing");
    if (ending === "cancel") await response.body.cancel();
    else {
      producer.error(new Error("application disconnected"));
      await expect(response.text()).rejects.toThrow("application disconnected");
    }
    expect(release).toHaveBeenCalledOnce();
  },
);
