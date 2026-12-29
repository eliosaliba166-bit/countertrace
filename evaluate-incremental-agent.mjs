import {runDemo} from './agent-demo-server.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const modes=['normal','retry','unknown','budget','source','source-conflict'];
const scenarios={};
for(const mode of modes)scenarios[mode]=await runDemo(mode);
const sourceHashes=Object.fromEntries(await Promise.all([
 'incremental-agent.mjs','minimax-canary.mjs','incremental-review.mjs','incremental-study.mjs',
 'agent-demo-server.mjs','agent-trace-view.mjs','surrogate-key-audit.mjs','surrogate-view.mjs',
 'example-surrogate-keys.json','example-incremental-issue.json','dbt-merge-evidence.mjs','example-compiled-merge.sql'
].map(async name=>[name,hash(await readFile(new URL(name,import.meta.url)))])));
const evidence={scope:'Deterministic local SQLite simulations. Tool failures and unknown faults are injected. No production or user results.',
 sourceHashes,scenarios};
const path=new URL('INCREMENTAL-AGENT-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(evidence,null,2)+'\n');
else if(JSON.stringify(JSON.parse(await readFile(path)))!==JSON.stringify(evidence))throw Error('Agent evidence mismatch');
console.log(JSON.stringify(Object.fromEntries(modes.map(m=>[m,{state:scenarios[m].state,calls:scenarios[m].calls}]))));
