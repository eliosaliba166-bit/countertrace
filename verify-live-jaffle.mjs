import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const run=(budget,probes)=>{
 const child=spawnSync(process.execPath,[path('./lineage-live-cli.mjs'),path('./jaffle-lineage-example.json'),
  path('./jaffle-live-adapter.mjs'),String(budget),'42',String(probes)],{encoding:'utf8',timeout:15000,maxBuffer:1024*1024,windowsHide:true});
 if(child.error||child.status!==0)throw Error(child.error?.message||child.stderr);
 return JSON.parse(child.stdout);
};
const small=run(21,4),large=run(40,12),capped=run(6,4);
assert.equal(small.calls,14);assert.equal(large.calls,30);assert.equal(capped.calls,0);
assert.deepEqual(small.decisions.map(d=>d.state),['review','review','not needed']);
assert.deepEqual(large.decisions.map(d=>d.state),['review','review','not needed']);
assert.equal(capped.decisions[0].state,'abstain');
const summarize=r=>({calls:r.calls,seed:r.seed,freshProbes:r.freshProbes,
 decisions:r.decisions.map(d=>({stage:d.stage,state:d.state,checks:d.rows.length,
  allPassed:d.rows.every(row=>row.passes)}))});
const evidence={scope:'Vendored Jaffle SQL executed locally in SQLite. Downstream adjustments and faults are simulated. Read-only local adapter, no production validation.',
 small:summarize(small),large:summarize(large),capped:summarize(capped)};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./LIVE-JAFFLE-LINEAGE-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
