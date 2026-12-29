import {planContractCoverage} from './contract-coverage-planner.mjs';
import {applyDbtFeedback} from './dbt-feedback.mjs';

// Run only operator-declared, lineage-checked tests through a caller tool.
// A failed comparison localizes a boundary discrepancy, not a causal defect.
export async function investigateBoundaries(manifest,results,contract,observe,
 {maxChecks=4,costBudget=1000,timeoutMs=2000,stopAfterFirst=false,preconditions=[],strategy='priority'}={}){
 if(typeof observe!=='function'||!Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>180000||
  typeof stopAfterFirst!=='boolean'||!Array.isArray(preconditions)||preconditions.length>12||
  new Set(preconditions).size!==preconditions.length||!['priority','max-checks'].includes(strategy)||
  (strategy==='max-checks'&&!stopAfterFirst))throw Error('Invalid investigation options');
 const plan=planContractCoverage(manifest,results,contract,null,{maxChecks,costBudget});
 const boundaries=plan.boundaries,base=applyDbtFeedback(manifest,results,null);
 for(const id of preconditions){
  if(typeof id!=='string'||manifest.nodes?.[id]?.resource_type!=='test')throw Error('Invalid precondition');
 }
 const unmet=preconditions.filter(id=>results.results.find(r=>r.unique_id===id)?.status!=='pass');
 if(unmet.length)return {state:'abstain',termination:'precondition not passed',unmet,spent:0,
  observations:[],trace:[],localized:[],discrepancies:[],unobserved:boundaries.filter(b=>b.status==='unobserved').map(b=>b.test)};
 const byTest=new Map(boundaries.map(b=>[b.test,b]));
 const parents=new Map(boundaries.map(b=>[b.test,boundaries.filter(p=>p.downstream===b.upstream).map(p=>p.test)]));
 const ancestors=new Map();
 function lineage(id,visiting=new Set()){
  if(ancestors.has(id))return ancestors.get(id);
  if(visiting.has(id))throw Error('Cyclic boundary contract');
  const next=new Set(visiting);next.add(id);const all=new Set();
  for(const p of parents.get(id)){all.add(p);for(const a of lineage(p,next))all.add(a);}
  ancestors.set(id,all);return all;
 }
 for(const id of byTest.keys())lineage(id);
 const status=new Map(boundaries.map(b=>[b.test,b.status])),observations=[],trace=[];
 let spent=0,termination='coverage exhausted';
 const localized=()=>boundaries.filter(b=>status.get(b.test)==='fail'&&
  [...ancestors.get(b.test)].every(p=>status.get(p)==='pass')).map(b=>b.test);
 while(true){
  if(stopAfterFirst&&localized().length){termination='first supported discrepancy';break;}
  const remaining=boundaries.filter(b=>status.get(b.test)==='unobserved');
  if(!remaining.length)break;
  if(observations.length>=maxChecks){termination='check budget';break;}
  const ready=remaining.filter(b=>[...ancestors.get(b.test)].every(p=>status.get(p)==='pass'||status.get(p)==='fail'));
  const affordable=ready.filter(b=>spent+b.cost<=costBudget);
  if(!affordable.length){termination=ready.length?'cost budget':'unsupported upstream evidence';break;}
  // Prefer prerequisites of an observed failure, then declared value per cost.
  const failed=boundaries.filter(b=>status.get(b.test)==='fail').map(b=>b.test);
  const relevance=b=>failed.filter(id=>ancestors.get(id).has(b.test)).length;
  affordable.sort((a,b)=>relevance(b)-relevance(a)||b.priority/b.cost-a.priority/a.cost||
   b.priority-a.priority||a.test.localeCompare(b.test));
  let chosen=affordable[0];
  if(strategy==='max-checks'){
   // Under equal per-check fault probabilities, maximize the number of
   // supported checks on the all-pass path. Respect prerequisite closure.
   const candidates=remaining.filter(b=>[...ancestors.get(b.test)].every(p=>
    status.get(p)==='pass'||status.get(p)==='unobserved'));
   let best=[],bestCost=Infinity,bestPriority=-1;
   for(let mask=1;mask<(1<<candidates.length);mask++){
    const subset=candidates.filter((_,i)=>mask&(1<<i));
    if(subset.length>maxChecks-observations.length)continue;
    const ids=new Set(subset.map(b=>b.test));
    if(!subset.every(b=>[...ancestors.get(b.test)].every(p=>status.get(p)==='pass'||ids.has(p))))continue;
    const cost=subset.reduce((s,b)=>s+b.cost,0),priority=subset.reduce((s,b)=>s+b.priority,0);
    if(cost>costBudget-spent)continue;
    if(subset.length>best.length||(subset.length===best.length&&
     (cost<bestCost||(cost===bestCost&&priority>bestPriority)))){
     best=subset;bestCost=cost;bestPriority=priority;
    }
   }
   const eligible=new Set(best.map(b=>b.test));
   const next=affordable.find(b=>eligible.has(b.test));
   if(!next){termination='unsupported upstream evidence';break;}
   chosen=next;
  }
  trace.push({stage:'plan',test:chosen.test,cost:chosen.cost,relatedFailures:relevance(chosen)});
  spent+=chosen.cost;
  let timer;const controller=new AbortController();
  try{
   const r=await Promise.race([Promise.resolve().then(()=>observe(chosen.test,{signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Tool timeout'));},timeoutMs);})]);
   if(r?.test!==chosen.test)throw Error('Tool returned a different test');
   const next={test:r.test,status:r.status,runId:r.runId};
   applyDbtFeedback(manifest,results,{manifestSha256:base.manifestSha256,
    incidentResultsSha256:base.incidentResultsSha256,observations:[...observations,next]});
   observations.push(next);status.set(next.test,next.status);
   trace.push({stage:'observation',test:next.test,status:next.status});
  }catch(error){termination='tool unavailable: '+String(error.message).slice(0,120);break;}
  finally{clearTimeout(timer);}
 }
 const discrepancies=boundaries.filter(b=>status.get(b.test)==='fail').map(b=>({test:b.test,
  upstreamUnverified:[...ancestors.get(b.test)].filter(p=>status.get(p)!=='pass')}));
 return {state:discrepancies.length?'review':boundaries.every(b=>status.get(b.test)==='pass')?'observed':'abstain',
  termination,spent,discrepancies,localized:localized(),unobserved:boundaries.filter(b=>status.get(b.test)==='unobserved').map(b=>b.test),
  unsupported:boundaries.filter(b=>status.get(b.test)==='unsupported result').map(b=>b.test),
  observations,trace,scope:'Declared boundary comparisons only. Localization requires passing declared ancestors. A discrepancy does not establish root cause.'};
}
