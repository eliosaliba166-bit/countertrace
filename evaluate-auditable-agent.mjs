import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {sqlCases} from './two-column-sql.mjs';
import {makePairPool,investigateTwoColumnChallenged} from './two-column-investigator.mjs';
import {runAuditableProbeAgent,verifyProbeReceipt} from './auditable-probe-agent.mjs';

const db=new DatabaseSync(':memory:'),pool=makePairPool(),rows=[];
const prepare=sql=>db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+sql+' as y from input');
const ref=(a,d)=>Math.floor(a*(10000-d)/10000);
try{
 for(const [id,sql,witness] of sqlCases){
  const stmt=prepare(sql),read=(a,d)=>stmt.get(a,d).y;
  for(const budget of [4,8,16]){
   const old=investigateTwoColumnChallenged(read,{budget,pool});
   const agent=runAuditableProbeAgent(read,pool,{budget});
   verifyProbeReceipt(agent,pool);
   const oldDetected=old.observations.some(o=>o.output!==ref(o.amount,o.discount));
   rows.push({id,budget,fault:!!witness,oldDetected,oldCalls:old.observations.length,
    agentDetected:agent.state==='violation',agentCalls:agent.observations.length,
    agentState:agent.state,witness:agent.witness});
  }
 }
}finally{db.close();}
const summary=[4,8,16].map(budget=>{
 const group=rows.filter(r=>r.budget===budget),faults=group.filter(r=>r.fault);
 return {budget,faults:faults.length,oldDetected:faults.filter(r=>r.oldDetected).length,
  agentDetected:faults.filter(r=>r.agentDetected).length,
  oldCalls:group.reduce((n,r)=>n+r.oldCalls,0),agentCalls:group.reduce((n,r)=>n+r.agentCalls,0),
  cleanFalseAlarms:group.filter(r=>!r.fault&&r.agentDetected).length};
});
const sha=b=>createHash('sha256').update(b).digest('hex');
const sources=Object.fromEntries(['evaluate-auditable-agent.mjs','auditable-probe-agent.mjs',
 'two-column-investigator.mjs','two-column-sql.mjs'].map(n=>[n,sha(readFileSync(new URL(n,import.meta.url)))]));
const report={scope:'Exploratory authored SQLite mutations on the declared probe pool. Compare stopping at a contract violation with the previous challenged planner. Cases were already inspected. Calls count tool observations, excluding setup. Receipt replay checks consistency, not source authenticity.',sources,summary,rows};
const url=new URL('AUDITABLE-AGENT-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,data);
if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==data)throw Error('Agent study differs');
console.log(JSON.stringify(summary));
