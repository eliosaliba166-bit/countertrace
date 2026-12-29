import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {retrieveReports} from './report-retrieval.mjs';
const [file,output]=process.argv.slice(2);
if(!file||!output)throw Error('Usage: node evaluate-incident-retrieval.mjs pinned-incident-tasks.jsonl new-report.json');
const bytes=await readFile(file);
const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(blob!=='3356f506e657d155011873ceaf5194eb4b3808f6')throw Error('Unexpected DataTrace source blob');
const tasks=bytes.toString('utf8').trim().split(/\r?\n/).map(JSON.parse);
const candidates=tasks.map((t,i)=>({id:'report-'+String(i).padStart(2,'0'),sql:t.source_incident.lifted_report_sql}));
const rows=tasks.map((t,i)=>{
 const methods={};
 for(const method of ['jaccard','bm25']){
  const ranked=retrieveReports(t.source_incident.user_query,candidates,{method});
  const target=ranked.find(c=>c.id===candidates[i].id).score;
  const above=ranked.filter(c=>c.score>target+1e-12).length;
  const tied=ranked.filter(c=>Math.abs(c.score-target)<=1e-12).length;
  const hit=k=>Math.max(0,Math.min(tied,k-above))/tied;
  methods[method]={rankInterval:[above+1,above+tied],expectedTop1:hit(1),expectedTop3:hit(3)};
 }
 return {task:t.task_id,methods};
});
const metrics=Object.fromEntries(['jaccard','bm25'].map(m=>[m,{
 top1:rows.reduce((s,r)=>s+r.methods[m].expectedTop1,0),
 top3:rows.reduce((s,r)=>s+r.methods[m].expectedTop3,0),total:rows.length}]));
const report={source:'https://github.com/HKUSTDial/datatrace/blob/main/data/incident_tasks.jsonl',gitBlob:blob,
 scope:'Cross-database request-to-report retrieval among ten report SQL snippets. Each task contributes one candidate. This measures association with the reported SQL, not fault localization or correctness. Database vocabulary may make retrieval easy. No SQL was executed. Ties receive fractional credit.',
 metrics,rows};
await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(metrics,null,2));
