import { build } from "esbuild";
import * as ts from "typescript";
import type { CloudMcpClient } from "./mcp.js";
import { verifyNativeScript } from "./native-verification.js";

/** Compile a finite fixture against the image-owned Playwright, never a remote browser. */
export async function nativeBrowserScript(
  body: string,
  secrets: readonly string[] = [],
) {
  const source = ts.createSourceFile(
    "native-fixture.ts",
    body,
    ts.ScriptTarget.Latest,
    true,
  );
  const imports = source.statements.filter(ts.isImportDeclaration);
  let statements = body;
  for (const declaration of [...imports].reverse())
    statements =
      statements.slice(0, declaration.pos) + statements.slice(declaration.end);
  const result = await build({
    stdin: {
      contents: `
import {chromium, expect, expect as browserExpect} from '@playwright/test';
import {mkdtemp, rm, readFile, writeFile} from 'node:fs/promises';
${imports.map((declaration) => declaration.getText(source)).join("\n")}
const sensitive=${JSON.stringify(secrets)};
const root='/workspace/.vibeeasy/verification/';
const dir=await mkdtemp(root+'run-');
let browser,phase='launch';
const explain=error=>sensitive.filter(Boolean).reduce((message,secret)=>message.split(secret).join('[redacted]'),String(error?.message ?? error)).replace(/(?:password|token|cookie|authorization)\\s*[:=]\\s*[^\\s,;]+/gi,'[redacted]').slice(0,1024);
try {
browser=await chromium.launch({channel:'chromium'});
const page=await browser.newPage({viewport:{width:640,height:480}});
page.setDefaultTimeout(30000);
${statements}
await page.setViewportSize({width:640,height:480});
await page.screenshot({path:dir+'/result.png'});
console.log(dir.slice(root.length)+'/result.png');
} catch(error) {
console.error('phase='+phase+' error='+error.name+' cause='+JSON.stringify(explain(error)));
try { await rm(dir,{recursive:true,force:true}); } catch(cleanup) { console.error('cleanup cause='+JSON.stringify(explain(cleanup))); }
process.exitCode=1;
} finally { try { await browser?.close(); } catch(cleanup) { console.error('browser cleanup cause='+JSON.stringify(explain(cleanup))); process.exitCode=1; } }
`,
      resolveDir: process.cwd(),
      loader: "ts",
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    plugins: [
      {
        name: "image-playwright",
        setup(build) {
          build.onResolve({ filter: /^@playwright\/test$/ }, () => ({
            path: "/opt/vibeeasy-playwright/node_modules/playwright/test.mjs",
            external: true,
          }));
        },
      },
    ],
  });
  const code = result.outputFiles[0]?.text;
  if (!code) throw new Error("Native fixture bundle is absent");
  return code;
}

export async function verifyNativeBrowser(
  client: CloudMcpClient,
  projectId: string,
  body: string,
  secrets: readonly string[] = [],
) {
  const result = await verifyNativeScript(
    client,
    projectId,
    await nativeBrowserScript(body, secrets),
  );
  return result ? (JSON.parse(result) as Record<string, unknown>) : undefined;
}

export async function verifyNativeMarker(
  client: CloudMcpClient,
  projectId: string,
  marker: string,
) {
  await verifyNativeBrowser(
    client,
    projectId,
    `
expect((await page.goto('http://127.0.0.1:5173')).status()).toBe(200);
await expect(page.getByText(${JSON.stringify(marker)}, {exact:true})).toBeVisible();
`,
  );
}
