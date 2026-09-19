export interface LogContext {
  workspaceId?: string;
  epoch?: number;
  operationId?: string;
  [key: string]: unknown;
}

export const logger = {
  info(message: string, context?: LogContext): void {
    console.log(JSON.stringify({ level: "info", time: new Date().toISOString(), message, ...context }));
  },
  warn(message: string, context?: LogContext): void {
    console.warn(JSON.stringify({ level: "warn", time: new Date().toISOString(), message, ...context }));
  },
  error(message: string, error?: unknown, context?: LogContext): void {
    const errMessage = error instanceof Error ? error.message : String(error ?? "");
    const stack = error instanceof Error ? error.stack : undefined;
    console.error(JSON.stringify({ level: "error", time: new Date().toISOString(), message, error: errMessage, stack, ...context }));
  },
};
