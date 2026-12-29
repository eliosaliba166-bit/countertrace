import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {investigateLearned} from './learned-probe-policy.mjs';
import {runAuditableProbeAgent} from './auditable-probe-agent.mjs';
import {makePairPool} from './two-column-investigator.mjs';
import {sqlCases} from './two-column-sql.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=read('LEARNED-PROBE-MODEL.json'),model=JSON.parse(bytes);
for(const [n,h] of Object.entries(model.sources))if(sha(read(n))!==h)throw Error('Changed model source '+n);
export const labCases=['clean','only-large','rare-pair','floor-discount','cap-2500'];
export function runLearnedPolicyLab(id='only-large',budget=8){
 if(!labCases.includes(id)||![4,8,16].includes(budget))throw Error('Invalid policy lab options');
 const expression=sqlCases.find(c=>c[0]===id)[1],db=new DatabaseSync(':memory:');
 try{
  const stmt=db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+expression+' as y from input');
  const observe=(a,d)=>stmt.get(a,d).y,pool=makePairPool();
  const learned=investigateLearned(observe,pool,model,budget);
  const audited=runAuditableProbeAgent(observe,pool,{budget});
  return {id,budget,expression,modelSha256:sha(bytes),learned,audited};
 }finally{db.close();}
}
