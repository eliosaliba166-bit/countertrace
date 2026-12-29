import fs from 'node:fs';
const source=JSON.parse(fs.readFileSync('WAVE11-SCALE.json','utf8'));
const make=(row,method)=>({candidateCount:row.domainCandidates,engine:'SQLite',method,p50Ms:row.p50Ms,p95Ms:row.p95Ms,
 throughputPerSecond:row.observations?Number((row.observations/(row.p50Ms/1000)).toFixed(2)):0,
 completionRate:row.state==='VERIFIED_WITHIN_BOUNDS'||row.state==='domain-match'?1:0,
 abstentionRate:row.state==='ABSTAINED'||row.state==='abstained'?1:0,
 outcome:row.state,observations:row.observations,peakMemory:row.peakMemory??'not measured',trials:row.trials});
const rows=[];
for(const method of ['cli','browserWorker'])for(const row of source[method])rows.push(make(row,method));
for(const method of ['cli','browserWorker'])for(const candidateCount of source.sizes)rows.push({candidateCount,engine:'PGlite',method,p50Ms:null,p95Ms:null,throughputPerSecond:null,completionRate:null,abstentionRate:null,outcome:'NOT_MEASURED',observations:null,peakMemory:'not measured',trials:0,reason:'No PGlite scale runner exists in the earlier wave measurements; cross-engine checks are correctness fixtures, not timing runs.'});
const report={schemaVersion:1,generatedUtc:new Date().toISOString(),source:'WAVE11-SCALE.json',environment:source.environment,backgroundLoad:source.environment.machineCaveat,percentileNote:'Each p95 is the maximum of five samples; it is not a stable population tail estimate.',measurement:'Existing one-column identity-domain exhaustive candidate check; throughput is observations divided by p50 duration.',rows,limitations:['SQLite CLI and browser worker are measured at all four sizes; peak memory was not measured.','PGlite correctness checks exist, but no comparable CLI/browser-worker scale measurements were recorded.','No production capacity claim.']};
fs.writeFileSync('WAVE12-SCALE.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({rows:rows.length,measured:rows.filter(x=>x.outcome!=='NOT_MEASURED').length,notMeasured:rows.filter(x=>x.outcome==='NOT_MEASURED').length}));
