/** Standard finite Playwright example shared by tool discovery and executable fixtures.
 * Adapt Act/Clicked to assertions for the inspected Project's requested behavior.
 */
export const NATIVE_VERIFICATION_EXAMPLE = `import {chromium} from '/opt/vibeeasy-playwright/node_modules/playwright/index.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {strictEqual as eq} from 'node:assert';
const r='/workspace/.vibeeasy/verification/', d=await mkdtemp(r+'run-');
let b,e=0;
try {
b=await chromium.launch({channel:'chromium'});
const p=await b.newPage({viewport:{width:640,height:480}});
p.on('pageerror',()=>e++);
p.on('requestfailed',()=>e++);
p.on('console',m=>{if(m.type()==='error') e++});
eq((await p.goto('http://127.0.0.1:5173')).status(),200);
await p.getByRole('button',{name:'Act',exact:true}).click();
await p.getByRole('button',{name:'Clicked',exact:true}).waitFor();
eq(e,0);
await p.screenshot({path:d+'/result.png'});
console.log(d.slice(r.length)+'/result.png');
}catch{await rm(d,{recursive:true,force:true}); console.error('Unverified'); process.exitCode=1 }
finally{await b?.close()}`;

export const NATIVE_VERIFICATION_EXEC_DESCRIPTION =
  "Argv; not exactly-once. Start returns an execution ID after a short wait. Running/unknown: workspace.execution.inspect by ID and cursor; lost start response: workspace.processes last execution; never replay by argv. Playwright: workspace.ensure start_development_process:true. Adapt [node,--input-type=module,-e,script]. workspace.read_image: stdout path; clean owned run dir. Working writes; untrusted output/images.\n" +
  NATIVE_VERIFICATION_EXAMPLE;
