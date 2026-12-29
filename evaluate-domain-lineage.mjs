import {verifyLineageDomain} from './verify-lineage-domain.mjs';
import {verifyLineageLive} from './verify-lineage-live.mjs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
let seed=81721;const initial=seed;
const random=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;};
const counts={};
for(const kind of ['clean','hidden integer','hidden fractional']){
 const c={cases:250,randomReview:0,domainReview:0,randomCalls:0,domainCalls:0};
 for(let i=0;i<c.cases;i++){
  const n=8+Math.floor(random()*30),fault=2*Math.floor(random()*(n-1))+1;
  const fn=x=>2*x+5+(kind==='hidden integer'&&x===fault||kind==='hidden fractional'&&x===fault+.5?9:0);
  const spec={stages:[{name:'Convert',scale:2,offset:0,
   rows:Array.from({length:n},(_,j)=>({id:String(j),input:2*j,output:fn(2*j)}))}]};
  const a=verifyLineageLive(spec,(_,x)=>fn(x),{freshProbes:24,seed:Math.floor(random()*4294967296)});
  const b=verifyLineageDomain(spec,(_,x)=>fn(x),{Convert:{firstTick:0,lastTick:2*(n-1),ticksPerUnit:1}});
  c.randomReview+=a.decisions[0].state==='review'?1:0;c.domainReview+=b.decisions[0].state==='review'?1:0;
  c.randomCalls+=a.calls;c.domainCalls+=b.calls;
 }
 counts[kind]=c;
}
assert.equal(counts['hidden integer'].domainReview,0);
assert.equal(counts['hidden fractional'].domainReview,250);
const path=name=>fileURLToPath(new URL(name,import.meta.url));
const child=spawnSync(process.execPath,[path('./lineage-domain-cli.mjs'),path('./jaffle-lineage-example.json'),
 path('./jaffle-live-adapter.mjs'),path('./jaffle-domains.json'),'7000'],{encoding:'utf8',timeout:15000,windowsHide:true});
if(child.error||child.status!==0)throw Error(child.error?.message||child.stderr);
const actual=JSON.parse(child.stdout);
assert.equal(actual.calls,6010);
assert.deepEqual(actual.decisions.map(d=>d.state),['review','review','not needed']);
const evidence={scope:'Synthetic discrete and off-lattice fault challenge plus vendored Jaffle SQL with simulated downstream stages. Review is conditional on the declared lattice and tolerance. Off-lattice faults remain invisible.',seed:initial,counts,
 jaffle:{calls:actual.calls,decisions:actual.decisions.map(d=>({stage:d.stage,state:d.state,checked:d.checked,domain:d.domain}))}};
console.log(JSON.stringify(evidence,null,2));
if(process.argv.includes('--save'))await writeFile(new URL('./DOMAIN-LINEAGE-EVALUATION.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
