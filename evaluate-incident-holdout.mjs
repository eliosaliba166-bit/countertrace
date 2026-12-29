import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {predictDataTrace} from './datatrace-paired-study.mjs';
const [mode,path]=process.argv.slice(2);
if(!['--freeze','--run'].includes(mode)||!path)throw Error('Usage: node evaluate-incident-holdout.mjs --freeze|--run <pinned incident_tasks.jsonl>');
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=readFileSync(path),git=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(git!=='3356f506e657d155011873ceaf5194eb4b3808f6')throw Error('Unexpected DataTrace Git blob');
const tasks=bytes.toString('utf8').trim().split(/\r?\n/).map(s=>JSON.parse(s));
const ids=tasks.map(t=>t.task_id).sort();
if(ids.length!==10||new Set(ids).size!==10||ids.some(id=>typeof id!=='string'))throw Error('Unexpected task inventory');
const names=['evaluate-incident-holdout.mjs','datatrace-paired-study.mjs','evaluate-datatrace.mjs',
 'DATATRACE-FIXTURE.json','dbt-learned-rank.mjs','DBT-RANK-MODEL-V2.json','dbt-source-review.mjs',
 'dbt-issue-ranker.mjs','dbt-context.mjs'];
const sources=Object.fromEntries(names.map(n=>[n,sha(readFileSync(new URL(n,import.meta.url)))]));
const plan={source:'https://github.com/HKUSTDial/datatrace/blob/main/data/incident_tasks.jsonl',
 gitBlob:git,sha256:sha(bytes),ids,sources,scope:'All ten incident tasks. Distinct from the fifteen previously inspected pilot tasks. Domain transfer is exploratory.'};
const freeze=new URL('DATA-INCIDENT-HOLDOUT-FREEZE.json',import.meta.url);
if(mode==='--freeze'){
 writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
 console.log('Frozen '+ids.length+' IDs and source hashes');
}else{
 if(JSON.stringify(JSON.parse(readFileSync(freeze,'utf8')))!==JSON.stringify(plan))throw Error('Frozen list or code changed');
 const fixture=JSON.parse(readFileSync(new URL('DATATRACE-STATIC-FIXTURE.json',import.meta.url),'utf8'));
 const rows=tasks.map(t=>{
  // The existing adapter accepts pilot project graphs and structured observations.
  // No incident gold or textual prompt enters inference.
  const project=fixture.projects[t.task_id.split('::')[0]];
  const prediction=project?predictDataTrace(project,[]):null;
  const ranking=prediction?.learned??[];
  const gold=t.gold?.root_cause?.node;
  const target=typeof gold==='string'&&gold.startsWith('model:')?'model.dt.'+gold.slice(6):
   typeof gold==='string'&&gold.startsWith('table:')?'source.dt.'+gold.slice(6):null;
  return {id:t.task_id,covered:ranking.length>0,top1:!!target&&ranking[0]===target,reason:project?'No structured observations':'No supported project graph'};
 });
 const n=rows.length,k=rows.filter(r=>r.top1).length,z=1.96,p=k/n,den=1+z*z/n;
 const center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 const report={scope:'Frozen incident-task transfer check. Pilot graph adapter cannot infer from unstructured incident artifacts. Exact-node all-task success treats abstention as no hit. Wilson interval assumes independent Bernoulli observations and is descriptive here.',
  freezeSha256:sha(readFileSync(freeze)),n,covered:rows.filter(r=>r.covered).length,top1:k,
  wilson95:[Math.max(0,center-half),Math.min(1,center+half)],rows};
 writeFileSync(new URL('DATA-INCIDENT-HOLDOUT-RESULT.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({n,covered:report.covered,top1:k,wilson95:report.wilson95}));
}
