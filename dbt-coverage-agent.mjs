import {applyDbtFeedback} from './dbt-feedback.mjs';

const upstream='test.shop.staging_matches_raw';
const downstream='test.shop.orders_match_stage';
const boundary=[upstream,downstream];

// Local, explicitly designated critical pipeline. Coverage is a policy input,
// not an inference that a passing aggregate proves each boundary correct.
export async function runCoverageAgent(manifest,results,observe,{budget=2,timeoutMs=30000}={}){
 if(!Number.isInteger(budget)||budget<0||budget>2||!Number.isInteger(timeoutMs)||timeoutMs<10||timeoutMs>30000||typeof observe!=='function')
  throw Error('Invalid coverage options');
 const base=applyDbtFeedback(manifest,results,null);
 const observations=[],trace=[];
 const initial=results.results;
 const valid=initial.length===2&&['test.shop.orders_match_raw','test.shop.raw_valid'].every(
  id=>initial.filter(r=>r.unique_id===id&&['pass','fail'].includes(r.status)).length===1)
  &&boundary.every(id=>manifest.nodes?.[id]?.resource_type==='test');
 if(!valid)return {state:'abstain',reason:'Unsupported initial checks or boundary catalog',observations,trace};
 const sourceValid=initial.find(r=>r.unique_id==='test.shop.raw_valid').status==='pass';
 if(!sourceValid)return {state:'abstain',reason:'Source validity failed',observations,trace};
 const finalPass=initial.find(r=>r.unique_id==='test.shop.orders_match_raw').status==='pass';
 for(const test of boundary){
  if(observations.length===budget)break;
  trace.push({stage:'plan',test,reason:test===upstream?'Critical upstream boundary':'Resolve remaining boundary discrepancy'});
  let timer;const controller=new AbortController();
  try{
   const r=await Promise.race([Promise.resolve().then(()=>observe(test,{signal:controller.signal})),
    new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Tool timeout'));},timeoutMs);})]);
   if(r?.test!==test)throw Error('Tool returned a different test');
   const next={test,status:r.status,runId:r.runId};
   applyDbtFeedback(manifest,results,{manifestSha256:base.manifestSha256,
    incidentResultsSha256:base.incidentResultsSha256,observations:[...observations,next]});
   observations.push(next);trace.push({stage:'observation',test,status:r.status});
   // A passing end-to-end check plus a passing upstream check leaves the
   // downstream boundary unobserved. Report that limitation explicitly.
   if(test===upstream&&r.status==='pass'&&finalPass)break;
  }catch(e){return {state:'abstain',reason:String(e.message).slice(0,160),observations,trace};}
  finally{clearTimeout(timer);}
 }
 const failed=observations.filter(r=>r.status==='fail').map(r=>r.test);
 const unobserved=boundary.filter(id=>!observations.some(r=>r.test===id));
 return {state:failed.length?'review':'abstain',reason:failed.length?'Observed boundary discrepancies require review':
  unobserved.length?'No discrepancy in observed boundaries; remaining boundaries are unverified':'Both boundary checks passed within the checked contract',
  failed,unobserved,observations,trace};
}
