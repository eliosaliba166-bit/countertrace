import {spawn} from 'node:child_process';
import {agentGate,makeCertificate,checkCertificate} from './wave5.mjs';
import {appendOutcome,autonomyFor,verifyLedger} from './governance-ledger.mjs';
import {verifyRepairHoldout} from './repair-holdout.mjs';

export function commandRole(command,{timeoutMs=5000}={}){
 if(typeof command!=='string'||!command.trim())throw Error('A shell command is required');
 return {async run(message,state){return await new Promise((resolve,reject)=>{const child=spawn(command,{shell:true,stdio:['pipe','pipe','pipe']});let out='',err='',done=false;const timer=setTimeout(()=>{if(!done){done=true;child.kill();reject(Object.assign(Error('role timed out'),{code:'ROLE_TIMEOUT'}));}},timeoutMs);child.stdout.setEncoding('utf8').on('data',x=>out+=x);child.stderr.setEncoding('utf8').on('data',x=>err+=x);child.on('error',e=>{if(done)return;done=true;clearTimeout(timer);reject(e);});child.on('close',code=>{if(done)return;done=true;clearTimeout(timer);if(code!==0)return reject(Error(`role exited ${code}: ${err.slice(0,300)}`));try{resolve(JSON.parse(out));}catch{reject(Error('role must print one JSON object'));}});child.stdin.end(JSON.stringify({message,state}));});}};
}

const expected='floor(a*(10000-d)/10000)';
export const scriptedAuthor={async run(_message,state){return {sql:state.initialSql??'case when a=6000 and d=2500 then 0 else floor(a*(10000-d)/10000) end',note:'scripted deterministic proposal'};}};
export const scriptedRepair={async run(message,state){return {sql:state.repairSql??expected,note:`scripted repair after ${message.verdict}`};}};

export async function orchestrate({author=scriptedAuthor,repair=scriptedRepair,maxRounds=3,contract={columns:['a','d'],min:0,max:10000,expected},state={},stageHook}={}){
 if(!Number.isInteger(maxRounds)||maxRounds<1)throw Error('maxRounds must be a positive integer');
 let ledger={schemaVersion:1,entries:[]};const trace=[];let message={type:'start',text:'Propose a bounded SQL change'};
 try{
  const proposal=await author.run(message,{...state,role:'Author'});trace.push({role:'Author',message,state:{...state},output:proposal});
  if(typeof proposal?.sql!=='string')throw Error('Author returned no SQL');let sql=proposal.sql;
  for(let round=1;round<=maxRounds;round++){
   const evidence=await agentGate({contract,sql,maxRounds:1,stageHook});trace.push({role:'Countertrace gate',message:{type:'verify',round,sql},state:{round,contract},output:evidence});
   if(evidence.state==='ABSTAINED')return {state:'ABSTAINED',stopReason:evidence.reasonCode??'LIVE_GATE_FAILURE',sql,trace,ledger};
   if(evidence.verdict==='VERIFIED_WITHIN_BOUNDS'){
    const checked=await (await import('./countertrace-api.mjs')).verify({sql,contract});let certificate=makeCertificate(contract,sql,checked.result,contract.budget??8);if(stageHook){const revised=await stageHook('certificate',certificate);if(revised!==undefined)certificate=revised;if(!certificate)return {state:'HUMAN_REVIEW',stopReason:'CERTIFICATE_RECORD_MISSING',sql,trace,ledger};if(!checkCertificate(certificate).valid)return {state:'REFUSED',stopReason:'CERTIFICATE_RECHECK_FAILED',sql,trace,ledger};}
    ledger=appendOutcome(ledger,{agent:'orchestrated',outcome:'approved',changeId:`round-${round}`,intentRegion:true,reviewed:true});if(stageHook){const revised=await stageHook('ledger',ledger);if(revised!==undefined)ledger=revised;if(!ledger)return {state:'HUMAN_REVIEW',stopReason:'LEDGER_RECORD_MISSING',sql,trace};if(!verifyLedger(ledger))return {state:'REFUSED',stopReason:'LEDGER_CHAIN_CORRUPT',sql,trace,ledger};}return {state:'VERIFIED_WITHIN_BOUNDS',stopReason:'evidence passed',sql,trace,ledger,trust:autonomyFor(ledger,'orchestrated'),certificate};}
   ledger=appendOutcome(ledger,{agent:'orchestrated',outcome:evidence.verdict==='REPAIR_OVERFITS'?'overfit repair rejected':'blocked',changeId:`round-${round}`,reviewed:true});if(stageHook){const revised=await stageHook('ledger',ledger);if(revised!==undefined)ledger=revised;if(!ledger)return {state:'HUMAN_REVIEW',stopReason:'LEDGER_RECORD_MISSING',sql,trace};if(!verifyLedger(ledger))return {state:'REFUSED',stopReason:'LEDGER_CHAIN_CORRUPT',sql,trace,ledger};}
   if(round===maxRounds)return {state:'ABSTAINED',stopReason:'ROUND_CAP_REACHED',sql,trace,ledger,trust:autonomyFor(ledger,'orchestrated')};
   const prior=sql;message={type:'counterexample',verdict:evidence.verdict,evidence:evidence.trace};const fixed=await repair.run(message,{...state,role:'Repair',round,priorSql:prior});trace.push({role:'Repair',message,state:{round,priorSql:prior},output:fixed});
   if(stageHook){let challenge=await verifyRepairHoldout({sql:fixed?.sql,contract,witness:evidence.rounds?.at(-1)?.counterexample});const revised=await stageHook('challenge',challenge);if(revised!==undefined)challenge=revised;if(!challenge?.verdict)return {state:'HUMAN_REVIEW',stopReason:'CHALLENGE_RECORD_MISSING',sql:fixed?.sql,trace,ledger};if(challenge.verdict!=='REPAIR_PASSES_HOLDOUT')return {state:challenge.verdict==='REPAIR_OVERFITS'?'REFUSED':'ABSTAINED',stopReason:challenge.reasonCode??'CHALLENGE_REJECTED',sql:fixed?.sql,trace,ledger};}
   if(typeof fixed?.sql!=='string')throw Error('Repair returned no SQL');sql=fixed.sql;
  }
 }catch(error){return {state:error.code==='ROLE_TIMEOUT'?'ABSTAINED':'ABSTAINED',stopReason:error.code??'ROLE_FAILURE',error:error.message,trace,ledger,trust:autonomyFor(ledger,'orchestrated')};}
}

if(process.argv[1]?.endsWith('orchestrator.mjs')){const result=await orchestrate();console.log(JSON.stringify(result,null,2));process.exitCode=result.state==='VERIFIED_WITHIN_BOUNDS'?0:1;}
