import {createHash} from 'node:crypto';
import {reviewIncrementalEvidence} from './incremental-review.mjs';
import {planFromEvidence,validationCanaries} from './minimax-canary.mjs';
import {reviewCompiledMerge} from './dbt-merge-evidence.mjs';

// The caller supplies an authorized isolated observation tool. The agent
// requests structured probes and never executes arbitrary SQL or applies fixes.
export async function runIncrementalAgent(initial,observe,{maxCalls=8,timeoutMs=2000,retries=1,sourceSql=null}={}){
 if(typeof observe!=='function'||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>30||
  !Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000||
  !Number.isInteger(retries)||retries<0||retries>2)throw Error('Invalid agent options');
 const episodes=structuredClone(Array.isArray(initial)?initial:[initial]);
 let review=reviewIncrementalEvidence(episodes),calls=0;
 const sourceEvidence=sourceSql===null?null:reviewCompiledMerge(sourceSql,episodes);
 const candidates=()=>sourceEvidence?.shape?
  review.compatible.filter(m=>m===sourceEvidence.shape.behavior):review.compatible;
 const events=[];
 const event=(stage,detail)=>events.push({stage,detail,calls});
 const finish=(state,reason)=>({state,reason,calls,maxCalls,compatible:candidates(),
  ...(sourceEvidence?{sourceEvidence}:{}),
  observations:episodes,history:review.history,events,
  scope:'Local finite behavior investigation. A surviving candidate requires human confirmation. No changes applied.'});
 event('intake','Validated supplied observations');
 if(sourceEvidence)event('source',sourceEvidence.state==='abstain'?
  'Unsupported SQL shape; continuing with observations only':'Checked supplied compiled SQL under declared assumptions');
 async function query(probe,stage){
  for(let attempt=0;attempt<=retries;attempt++){
   if(calls>=maxCalls)throw Error('Observation budget exhausted');
   calls++;event(stage,'Request '+(attempt+1));
   let timer;const controller=new AbortController();
   try{
    const observed=await Promise.race([
     Promise.resolve().then(()=>observe(structuredClone(probe),{signal:controller.signal})),
     new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Tool timed out'));},timeoutMs);})
    ]);
    const episode={...structuredClone(probe),observed};
    const next=reviewIncrementalEvidence([...episodes,episode]);
    episodes.push(structuredClone(episode));review=next;
    event('evidence','Validated response; '+candidates().length+' compatible behaviors');
    return;
   }catch(error){
    event('tool failure',String(error?.message||error).slice(0,160));
    if(attempt===retries)throw Error('Observation tool failed or returned invalid evidence');
   }finally{clearTimeout(timer);}
  }
 }
 try{
  while(candidates().length>1){
   if(episodes.length>=18)return finish('abstain','Observation history limit reached');
   const {plan}=planFromEvidence(episodes);
   if(!plan?.probe)return finish('abstain','No discriminating probe available');
   event('plan','Select bounded discriminating probe');
   await query(plan.probe,'probe');
  }
  if(!candidates().length)return finish('abstain','No listed behavior fits the evidence');
  const survivor=candidates()[0];
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  for(const probe of validationCanaries()){
   if(episodes.some(e=>same(e.initial,probe.initial)&&same(e.incoming,probe.incoming))){
    event('validation','Previously supplied matching probe; skipped');continue;
   }
   if(episodes.length>=20)return finish('abstain','Observation history limit reached');
   await query(probe,'validate');
   if(!candidates().includes(survivor))return finish('abstain','Fresh validation contradicts the candidate');
  }
  const fingerprint=createHash('sha256').update(JSON.stringify(review.history.map(h=>h.sha256))).digest('hex');
  event('review','Candidate and supplied validation evidence ready for human review');
  return {...finish('review','One listed behavior matches supplied evidence'),fingerprint};
 }catch(error){event('abstain',String(error.message||error));return finish('abstain',String(error.message||error));}
}
