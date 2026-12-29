import {diagnose,verifyProposal,numericallyClose,contractMagnitude,expected} from './core.mjs';
import {classifyEvidence} from './fault-model.mjs';

// Reproducible stratified samples cover separate portions of the declared
// interval. The seed is recorded with the evidence for replay.
export function freshProbeInputs(contract,seed=0){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid verification seed');
 let state=seed>>>0;
 for(const ch of JSON.stringify([contract.a,contract.b,contract.probes[0],contract.probes.at(-1)]))
  state=Math.imul(state^ch.charCodeAt(0),16777619)>>>0;
 const lo=contract.probes[0],span=contract.probes.at(-1)-lo;
 return Array.from({length:6},(_,i)=>{
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return lo+span*(i+.15+.7*state/4294967296)/6;
 });
}

// Allocate a bounded number of probes across the largest remaining gaps.
// Equal subdivisions minimize the largest gap for this allocation. A small
// seeded displacement reduces predictability at the cost of exact minimax spacing.
export function coverageProbeInputs(contract,seen,count,seed=0){
 if(!Number.isInteger(count)||count<0||count>6||!Number.isInteger(seed)||seed<0||seed>0xffffffff)
  throw Error('Invalid coverage probe options');
 const lo=contract.probes[0],hi=contract.probes.at(-1);
 const points=[...new Set([lo,hi,...seen].filter(x=>Number.isFinite(x)&&x>=lo&&x<=hi))].sort((a,b)=>a-b);
 const gaps=points.slice(1).map((right,i)=>({left:points[i],right,slots:0}));
 for(let i=0;i<count;i++){
  let best=0;
  for(let j=1;j<gaps.length;j++)
   if((gaps[j].right-gaps[j].left)/(gaps[j].slots+1)>(gaps[best].right-gaps[best].left)/(gaps[best].slots+1))best=j;
  gaps[best].slots++;
 }
 let state=seed>>>0;
 return gaps.flatMap(({left,right,slots})=>Array.from({length:slots},(_,i)=>{
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  const jitter=(state/4294967296-.5)*.24;
  return left+(right-left)*(i+1+jitter)/(slots+1);
 }));
}

// A bounded, deterministic diagnostic agent. The caller supplies a trusted
// synchronous observation tool. This module never applies a repair.
export function runDiagnosticAgent(contract,observe,{maxQueries=16,classify=classifyEvidence,memory=null,verificationSeed=0,verificationStrategy='coverage'}={}){
 if(!Number.isInteger(maxQueries)||maxQueries<1||maxQueries>100)throw Error('Invalid query limit');
 if(!['coverage','stratified'].includes(verificationStrategy))throw Error('Invalid verification strategy');
 if(typeof observe!=='function')throw Error('Observation tool required');
 const events=[];let queries=0;
 const seen=new Set();
 const record=(state,detail)=>events.push({state,detail,queries});
 record('plan','Select probes from the declared contract');
 const limit=Error('Observation budget exhausted');
 let memoryHint=null,memoryHit=null;const memoryObservations=[];
 const observeTool=x=>{
  if(queries>=maxQueries)throw limit;
  queries++;
  seen.add(x);
  const value=observe(x);
  if(!Number.isFinite(value))throw Error('Non-finite observation');
  record('observe','Query input '+x);
  return value;
 };
 if(memory?.lookupContract){try{memoryHint=memory.lookupContract(contract);if(memoryHint){const observed=observeTool(memoryHint.witnessInput),target=expected(contract,memoryHint.witnessInput);memoryObservations.push([memoryHint.witnessInput,observed]);memoryHit={input:memoryHint.witnessInput,observed,expected:target,matches:numericallyClose(observed,target,contractMagnitude(contract)),occurrences:memoryHint.occurrences};record('memory_hit',`seen before: tried remembered counterexample ${memoryHint.witnessInput} first`);}}catch{record('memory','Incident memory lookup failed; continuing without it.');}}
 let report;
 try{
  record('preflight','Repeat one probe to check for observable nondeterminism');
  const first=contract.probes[0], a=observeTool(first), b=observeTool(first);
  if(!numericallyClose(a,b,contractMagnitude(contract)))throw Error('Repeated observation changed');
  const tool=x=>x===first?a:observeTool(x);
  record('diagnose','Run bounded candidate search and holdout checks');
  report=diagnose(contract,tool,6,'active',memoryObservations);
 }catch(error){
  record('abstain',error===limit?'Observation budget exhausted':String(error.message||error));
  return {report:null,agent:{state:'abstain',queries,maxQueries,events}};
 }
 let prior=null;
 if(memory){
  try{
   prior=memory.lookup(contract,report);
   if(prior)record('recall','Similar residual pattern seen '+prior.occurrences+' time(s), last state '+prior.lastState);
  }catch{record('recall','Local incident memory unavailable');}
 }
 const finish=(state,model)=>{
  let incident=null;
  if(memory){
   try{incident=memory.remember(contract,report,state);}
   catch{record('remember','Local incident memory unavailable');}
  }
  return {report,agent:{state,queries,maxQueries,events,model,incident,prior,memoryHit}};
 };
 let model;
 try{
  model=classify(contract,report);
  record('classify',model.label?'Local model suggests '+model.label:'Local model '+model.state);
 }catch(error){
  model={state:'unavailable',label:null,reason:String(error.message||error)};
  record('classify','Local model unavailable');
 }
 let state;
 // A confident nonlinear prediction conflicts with the proposed affine repair.
 // The model can veto a proposal, and can never authorize one.
 if(report.proposal&&model.state==='advisory'&&model.label==='nonlinear'){
  report.proposal=null;report.repairAvailable=false;report.proposalVerification=null;
  record('abstain','Model flags possible nonlinear behavior despite affine fit');
  return finish('abstain',model);
 }
 if(report.proposal){
  record('verify','Check proposed arithmetic against contract holdouts');
  const verification=verifyProposal(contract,report.proposal);
  // Test an inverse adapter against actual observations at previously unused
  // inputs. This is evidence for the sampled range, not a deployed repair.
  const fit=report.affine;
  const factor=contract.a/fit.a,offset=contract.b-factor*fit.b;
  const evidence={state:'abstain',strategy:verificationStrategy,rows:[],seed:verificationSeed,scope:'Fresh local probes only'};
  report.behaviorVerification=evidence;
  try{
   if(!fit.holdoutMatches||!Number.isFinite(factor)||!Number.isFinite(offset)||
    Math.abs(factor)>1e12||Math.abs(offset)>1e15)throw Error('Observed mapping cannot be safely inverted');
   const required=Math.min(6,maxQueries-queries);
   if(required<3)throw limit;
   const inputs=verificationStrategy==='coverage'?coverageProbeInputs(contract,seen,required,verificationSeed):freshProbeInputs(contract,verificationSeed);
   for(const x of inputs){
    if(seen.has(x)||!Number.isFinite(x))continue;
    const observed=observeTool(x),corrected=factor*observed+offset,target=contract.a*x+contract.b;
    const passes=numericallyClose(corrected,target,contractMagnitude(contract));
    evidence.rows.push({x,observed,corrected,target,passes});
    if(!passes)throw Error('Observed correction failed a fresh probe');
    if(evidence.rows.length===required)break;
   }
   if(evidence.rows.length!==required)throw Error('Insufficient distinct fresh probes');
   evidence.state='passed';evidence.adapter={scale:factor,offset};
   record('verify','Observed correction passed '+required+' fresh probes');
  }catch(error){
   evidence.reason=error===limit?'Observation budget exhausted':String(error.message||error);
   record('abstain',evidence.reason);
  }
  state=verification.passed===verification.total&&evidence.state==='passed'?'review':'abstain';
  record(state,state==='review'?'Human approval required before any change':'Proposal failed verification');
  if(state==='abstain'){report.proposal=null;report.repairAvailable=false;report.proposalVerification=null;}
 }else if(report.status==='Contract matches sampled behavior'){
  // A matching fixed sample can miss a fault between its points. Check fresh
  // stratified inputs before reporting completion, within the same budget.
  const evidence={mode:'contract',strategy:verificationStrategy,state:'abstain',rows:[],seed:verificationSeed,scope:'Fresh local probes only'};
  report.behaviorVerification=evidence;
  try{
   const required=Math.min(6,maxQueries-queries);
   if(required<3)throw limit;
   const inputs=verificationStrategy==='coverage'?coverageProbeInputs(contract,seen,required,verificationSeed):freshProbeInputs(contract,verificationSeed);
   for(const x of inputs){
    if(seen.has(x)||!Number.isFinite(x))continue;
    const observed=observeTool(x),target=contract.a*x+contract.b;
    const passes=numericallyClose(observed,target,contractMagnitude(contract));
    evidence.rows.push({x,observed,corrected:observed,target,passes});
    if(!passes){report.status='Fresh probe mismatch';throw Error('Fresh probe found a contract mismatch');}
    if(evidence.rows.length===required)break;
   }
   if(evidence.rows.length!==required)throw Error('Insufficient distinct fresh probes');
   evidence.state='passed';state='complete';record(state,'Fixed and fresh sampled behavior matches the contract');
  }catch(error){
   evidence.reason=error===limit?'Observation budget exhausted':String(error.message||error);
   state='abstain';record(state,evidence.reason);
  }
 }else{
  state='abstain';record(state,'No supported repair proposal');
 }
 return finish(state,model);
}
