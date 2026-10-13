// Fixed development transport/security contract, never an environment override.
// App packaging copies this browser-safe module into its standalone source.
export const DEV_SERVER_PORT = 5173;
export const LOCAL_APP_ORIGIN = `http://127.0.0.1:${DEV_SERVER_PORT}`;
