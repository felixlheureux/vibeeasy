import { createAuthClient } from "better-auth/react";
// Same-origin, host-only sessions. Never infer an auth origin from user input.
export const authClient = createAuthClient({ fetchOptions: { retry: 0 } });
