import { defineConfig } from "vitest/config";
import sharedConfig from "./vitest.shared.js";

// Share isolation, mock hygiene, retries and deadlines without selecting Node's
// pool. cloudflareTest owns the Workers pool. Two isolated workerd processes
// retain parallel files while bounding the heavier runtime's admission.
const { pool: _nodePool, ...test } = sharedConfig.test ?? {};
export default defineConfig({ test: { ...test, maxWorkers: 2 } });
