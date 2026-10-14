// Forwarding is retired. Task 511 deletes this deployment unit before rollout.
export default {
  fetch(_request: Request): Response {
    return new Response("Not Found", { status: 404 });
  },
};
