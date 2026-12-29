import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makePairPool} from './two-column-investigator.mjs';
import {investigateLearned} from './learned-probe-policy.mjs';
import {runAuditableProbeAgent} from './auditable-probe-agent.mjs';
import {generatedCases,netContract} from './generated-probe-corpus.mjs';
import {withGeneratedSql,shuffled} from './generated-probe-sql.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const modelBytes=read('LEARNED-PROBE-MODEL.json'),model=JSON.parse(modelBytes);
for(const [name,hash] of Object.entries(model.sources))if(sha(read(name))!==hash)throw Error('Frozen source changed: '+name);
const pool=makePairPool(),cases=generatedCases('test'),rows=[];
if(cases.some(c=>model.training.families.includes(c.family)))throw Error('Training family overlap');
const corners=[[0,0],[10000,10000],[10000,0],[0,10000],[1,1],[9999,9999],[5000,5000],
 [10000,1],[1,10000],[5000,2001],[4999,2000],[9999,100],[100,9999],[100,100],[2000,2000],[5001,5000]];
const boundary=[...corners,...pool.filter(p=>!corners.some(q=>q[0]===p[0]&&q[1]===p[1]))];
function runFixed(read,pairs,budget){
 let calls=0;
 for(const [a,d] of pairs.slice(0,budget)){
  calls++;if(read(a,d)!==netContract(a,d))return {detected:true,calls};
 }
 return {detected:false,calls};
}
withGeneratedSql(prepare=>{
 for(const [index,c] of cases.entries()){
  const read=prepare(c.sql),[a,d]=c.witness;
  if(read(a,d)===netContract(a,d))throw Error('Invalid held-out witness '+c.id);
  for(const budget of [4,8,16]){
   const learned=investigateLearned(read,pool,model,budget);
   const audited=runAuditableProbeAgent(read,pool,{budget});
   const fixed=runFixed(read,boundary,budget);
   const random=Array.from({length:50},(_,seed)=>runFixed(read,shuffled(pool,100000+index*50+seed),budget));
   rows.push({id:c.id,family:c.family,budget,witness:c.witness,
    learned:{detected:learned.state==='violation',calls:learned.observations.length},
    audited:{detected:audited.state==='violation',calls:audited.observations.length},boundary:fixed,
    random:{trials:random.length,hits:random.filter(r=>r.detected).length,calls:random.reduce((s,r)=>s+r.calls,0)}});
  }
 }
});
const summary=[4,8,16].map(budget=>{
 const g=rows.filter(r=>r.budget===budget);
 const aggregate=name=>({detected:g.filter(r=>r[name].detected).length,calls:g.reduce((s,r)=>s+r[name].calls,0)});
 return {budget,cases:g.length,learned:aggregate('learned'),audited:aggregate('audited'),boundary:aggregate('boundary'),
  random:{hits:g.reduce((s,r)=>s+r.random.hits,0),trials:g.length*50,calls:g.reduce((s,r)=>s+r.random.calls,0)}};
});
const report={scope:'Authored SQL mutation families held out from fitting, on the same finite probe pool. Not independent real incidents. Random trials are correlated replays. A violation requires an observed mismatch. No generalization or production superiority is established.',
 modelSha256:sha(modelBytes),testFamilies:[...new Set(cases.map(c=>c.family))].sort(),summary,rows};
const url=new URL('LEARNED-PROBE-HOLDOUT.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,data,{flag:'wx'});
else if(process.argv.includes('--verify')){
 if(readFileSync(url,'utf8')!==data)throw Error('Holdout replay differs');
}else throw Error('Pass --write or --verify');
console.log(JSON.stringify(summary));
