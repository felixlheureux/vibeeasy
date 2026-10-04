import { expect, it } from "vitest";
import { parseId } from "../../packages/contracts/src/index.js";
import { cloudTestConfig } from "./config.js";
import { CloudAcceptanceWorld, createRunId } from "./fixtures.js";
import { CloudMcpClient } from "./mcp.js";
import { CloudOAuthFlow } from "./oauth.js";
import { CloudflareFixture } from "./providers/cloudflare.js";
import { GitHubRepositoryFixture } from "./providers/github.js";

const diagnostic = String.raw`
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {spawn} from 'node:child_process';
const base='/opt/vibeeasy-code-intelligence/';
let source=await readFile(base+'outline-server.mjs','utf8');
source=source.replaceAll('from "./','from "'+base);
source=source.replace('const pending = new Map();','const started=Date.now(); const trace=(value)=>process.stderr.write(JSON.stringify({ms:Date.now()-started,...value})+"\\n"); const pending = new Map();');
source=source.replace('const id = nextId++;','const id = nextId++; trace({send:id,method,command:params?.command,argsCommand:params?.arguments?.[0]});');
source=source.replace('function receive(message) {','function receive(message) { if(message.method==="$/progress") trace({progress:message.params?.value?.kind,token:message.params?.token}); else if(typeof message.id==="number") trace({receive:message.id,method:message.method,error:!!message.error});');
const path='/workspace/project/.task193-semantic-diagnostic.mjs';
await writeFile(path,source);
const traces=[];
const child=spawn(process.execPath,[path,crypto.randomUUID(),'5189','30000','1000','256','1048576','1000','1000','4096','200','16','262144','262144'],{stdio:['ignore','ignore','pipe']});
child.stderr.on('data',chunk=>{if(traces.join('').length<24000)traces.push(chunk.toString());});
try {
const deadline=Date.now()+40000;
let ready=false;
while(Date.now()<deadline){
try{ const r=await fetch('http://127.0.0.1:5189/health'); if(r.ok){ready=true;break;} }catch{}
await new Promise(r=>setTimeout(r,100));
}
if(!ready)throw Error('diagnostic_start_failed');
const start=Date.now();
const response=await fetch('http://127.0.0.1:5189/outline',{method:'POST',body:JSON.stringify({path:'src/App.tsx',source_generation:1}),signal:AbortSignal.timeout(35000)});
const body=await response.json();
console.log(JSON.stringify({status:response.status,queryMs:Date.now()-start,category:body.category,symbols:body.symbols?.length,trace:traces.join('')}));
}finally{child.kill('SIGTERM');await unlink(path);}
`;

it("records bounded pinned semantic timing on owned development compute", async () => {
  const config = cloudTestConfig();
  const runId = createRunId();
  await new CloudflareFixture(config.cloudflare).verifyNativeTarget();
  await CloudAcceptanceWorld.run(config, async (world) => {
    const oauth = await CloudOAuthFlow.create(config.authUrl, runId, world.postgres, (email) => { world.userEmail = email; });
    world.workspaceId = (await world.postgres.personalWorkspace(oauth.email)).internalId;
    world.client = await CloudMcpClient.authorize(config.platformUrl, oauth);
    const client = world.client;
    await client.listTools();
    const created = await client.callTool("projects.create", { name: `Semantic diagnostic ${runId}` });
    const projectId = String(created.id);
    world.projectId = parseId("project", projectId);
    world.github = await GitHubRepositoryFixture.connect(config.github, `project-${world.projectId}`);
    await client.callTool("workspace.ensure", { project_id: projectId });
    const result = await client.callTool("workspace.exec", { project_id: projectId, argv: ["node", "--input-type=module", "--eval", diagnostic] });
    expect(result).toMatchObject({ exit_code: 0, timed_out: false, execution_outcome: "completed" });
    console.info("TASK193_SEMANTIC_TIMING", JSON.stringify({ projectId, stdout: result.stdout, stderr: result.stderr }));
  }, runId);
});
