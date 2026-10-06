/** Preview owns embedding policy; customer policies retain every other directive. */
export function previewEmbeddingResponse(
  response: Response,
  dashboardUrl: string,
): Response {
  if (
    response.status === 101 ||
    !/^text\/html(?:\s*;|$)/i.test(response.headers.get("Content-Type") ?? "")
  )
    return response;
  const origin = new URL(dashboardUrl).origin;
  const headers = new Headers(response.headers);
  const policies = (headers.get("Content-Security-Policy") ?? "").split(",");
  headers.set(
    "Content-Security-Policy",
    policies
      .map((policy) => {
        const directives = policy
          .split(";")
          .map((value) => value.trim())
          .filter(
            (value) =>
              value &&
              value.split(/\s+/)[0]?.toLowerCase() !== "frame-ancestors",
          );
        directives.push(`frame-ancestors ${origin}`);
        return directives.join("; ");
      })
      .join(", "),
  );
  // CSP now owns framing, including applications which supplied SAMEORIGIN/DENY.
  headers.delete("X-Frame-Options");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
