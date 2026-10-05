import platform from "../../../src/index.js";

/** Node protocol harness: provider only writes request-owned props/auth here.
 * Actual ExecutionContext and Service Binding behavior is proved in workerd.
 */
export default {
  request(
    input: Parameters<typeof platform.request>[0],
    init?: RequestInit,
    env?: Parameters<typeof platform.request>[2],
  ) {
    return platform.request(input, init, env, {} as never);
  },
};
