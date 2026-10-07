import { createAuthEndpoint } from "better-auth/api";
import { ResetPasswordInputSchema } from "./protocol";

// Server-only extension: no HTTP path, admin session, role escalation or cookies.
// Pinned admin.setUserPassword requires an admin session even on the server.
export function recoveryPlugin(userId?: string) {
  return {
    id: "first-user-recovery",
    endpoints: {
      recoverFirstUserPassword: createAuthEndpoint.serverOnly(
        {
          method: "POST",
          body: ResetPasswordInputSchema.pick({ password: true }),
        },
        async (ctx) => {
          if (!userId) throw new Error("Recovery unavailable.");
          const credential =
            await ctx.context.internalAdapter.findCredentialAccount(userId);
          if (!credential?.password || credential.accountId !== userId)
            throw new Error("Recovery unavailable.");
          const hash = await ctx.context.password.hash(ctx.body.password);
          await ctx.context.internalAdapter.updatePassword(userId, hash);
          return { status: true };
        },
      ),
    },
  };
}
