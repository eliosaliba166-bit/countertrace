import { writeFile } from 'node:fs/promises';
import { agentGate } from './wave5.mjs';
import { suggestSmallestFix } from './smallest-fix-suggester.mjs';

const contract={columns:['a','d'],min:0,max:10000,expected:'floor(a*(10000-d)/10000)'};
const base='floor(a*(10000-d)/10000)+1';
const cases=[
 {id:'authored-clean-repair',label:'Authored synthetic: constant offset',sql:base,proposal:contract.expected},
 {id:'authored-witness-overfit',label:'Authored synthetic: witness-only branch',sql:base,proposal:'case when a=6000 and d=2500 then 4500 else floor(a*(10000-d)/10000)+1 end'},
 {id:'authored-no-repair',label:'Authored synthetic: unchanged faulty expression',sql:base,proposal:base}
];
const rows=[];
for(const item of cases){
 const gate=await agentGate({contract,sql:item.sql,maxRounds:2,repairProposer:{complete:async()=>item.proposal}});
 const witness=gate.rounds?.[0]?.counterexample;
 const suggestion=await suggestSmallestFix({sql:item.sql,contract,witness,seed:1313,corpusCase:item.id});
 const repair=gate.rounds?.[0]?.repairReview;
 const gateProbes=(gate.rounds??[]).reduce((n,r)=>n+(r.probesUsed??0)+(r.repairReview?.holdoutCount??0),0);
 rows.push({id:item.id,label:item.label,agentGate:gate.verdict,repairsFound:gate.verdict==='VERIFIED_WITHIN_BOUNDS'?1:0,
  holdoutPass:repair?.verdict==='REPAIR_PASSES_HOLDOUT',overfitRejected:repair?.verdict==='REPAIR_OVERFITS',
  gateProbesUsed:gateProbes,suggestionProbesUsed:suggestion.probesUsed??0,probesUsed:gateProbes+(suggestion.probesUsed??0),roundsUsed:gate.rounds?.length??0,
  suggester:{checked:suggestion.checkedCandidates,passing:suggestion.suggestions.length,probesUsed:suggestion.probesUsed??0,miss:suggestion.miss?.reason??null},
  failure:gate.verdict==='VERIFIED_WITHIN_BOUNDS'?null:gate.verdict});
}
const json=JSON.stringify({format:1,source:'Three authored synthetic numeric fixtures. Wave 12 dbt-lite results contain no authored mutations and no model-level contracts.',method:'Agent gate used a deterministic proposer per fixture. The smallest-fix suggester used its fixed rules, SQLite, SQLite WASM and generated hold-outs. Probe counts include gate, gate hold-out, suggester SQLite, SQLite WASM and suggester hold-out probes; rounds count gate checks.',counts:{fixtures:rows.length,repairsFound:rows.filter(r=>r.repairsFound).length,holdoutPass:rows.filter(r=>r.holdoutPass).length,overfitRejected:rows.filter(r=>r.overfitRejected).length,gateProbesUsed:rows.reduce((n,r)=>n+r.gateProbesUsed,0),suggestionProbesUsed:rows.reduce((n,r)=>n+r.suggestionProbesUsed,0),probesUsed:rows.reduce((n,r)=>n+r.probesUsed,0),roundsUsed:rows.reduce((n,r)=>n+r.roundsUsed,0),failures:rows.filter(r=>r.failure).map(r=>({id:r.id,reason:r.failure}))},dbtLite:{queries:58,authoredMutations:0,repairCases:0,reason:'Wave 12 found no authored model-level contracts; no repair outcome can be scored.'},rows},null,2)+'\n';await writeFile('REPAIR-BENCHMARK-RESULTS.json',json);await writeFile('browser/evidence/REPAIR-BENCHMARK-RESULTS.json',json);console.log(JSON.stringify(JSON.parse(json).counts,null,2));
