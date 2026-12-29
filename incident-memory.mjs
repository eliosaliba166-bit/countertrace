import {createHash} from 'node:crypto';
const hash=value=>createHash('sha256').update(value).digest('hex');
const states=new Set(['complete','review','abstain']);
const restore=Symbol('restore');
function fingerprint(contract,report){
 if(!report||!report.violations||!Array.isArray(report.holdout))return null;
 const residuals=report.holdout.map(r=>r.observed-r.expected);
 if(residuals.some(v=>!Number.isFinite(v)))return null;
 const magnitude=Math.max(...residuals.map(Math.abs));
 if(!magnitude)return null;
 const shape=residuals.map(v=>Math.round(v/magnitude*1e6)/1e6);
 // Group proportional residual patterns for the same contract and status.
 return hash(JSON.stringify([contract.a,contract.b,contract.probes,report.holdout.map(r=>r.x),report.status,shape]));
}
function contractFingerprint(contract){return hash(JSON.stringify([contract.a,contract.b,contract.probes,contract.holdout]));}
export function createIncidentMemory(capacity=100){
 if(!Number.isInteger(capacity)||capacity<1||capacity>500)throw Error('Invalid memory capacity');
 const entries=new Map();
 const lookup=(contract,report)=>{
  const key=fingerprint(contract,report),prior=key?entries.get(key):null;
  return prior?{occurrences:prior.count,lastState:prior.state}:null;
 };
 const remember=(contract,report,state)=>{
  if(!states.has(state))throw Error('Invalid incident state');
  const key=fingerprint(contract,report);if(!key)return null;
  const prior=entries.get(key),witness=report.holdout.find(row=>row.observed!==row.expected)?.x??null,entry={count:Math.min(Number.MAX_SAFE_INTEGER,(prior?.count??0)+1),state,contractKey:contractFingerprint(contract),witnessInput:Number.isFinite(witness)?witness:null};
  entries.delete(key);entries.set(key,entry);
  while(entries.size>capacity)entries.delete(entries.keys().next().value);
  return {occurrences:entry.count,lastState:state};
 };
 const lookupContract=contract=>{const key=contractFingerprint(contract),entry=[...entries.values()].reverse().find(x=>x.contractKey===key&&Number.isFinite(x.witnessInput));return entry?{witnessInput:entry.witnessInput,occurrences:entry.count,lastState:entry.state}:null;};
 const snapshot=()=>{
  const payload={version:1,capacity,entries:[...entries].map(([key,v])=>[key,{...v}])};
  return {...payload,checksum:hash(JSON.stringify(payload))};
 };
 return {lookup,lookupContract,remember,snapshot,[restore](values){
  for(const [key,value] of values)entries.set(key,value);
 }};
}
export function restoreIncidentMemory(snapshot){
 if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.entries)||
  snapshot.entries.length>snapshot.capacity||!Number.isInteger(snapshot.capacity)||
  snapshot.entries.some(e=>!Array.isArray(e)||e.length!==2||typeof e[0]!=='string'||!/^[a-f0-9]{64}$/.test(e[0])||
   !Number.isSafeInteger(e[1]?.count)||e[1].count<1||!states.has(e[1]?.state)||
   e[1]?.contractKey!==undefined&&!/^[a-f0-9]{64}$/.test(e[1].contractKey)||e[1]?.witnessInput!==undefined&&e[1].witnessInput!==null&&!Number.isFinite(e[1].witnessInput))||
  new Set(snapshot.entries.map(e=>e[0])).size!==snapshot.entries.length)throw Error('Invalid memory snapshot');
 const payload={version:1,capacity:snapshot.capacity,entries:snapshot.entries};
 if(hash(JSON.stringify(payload))!==snapshot.checksum)throw Error('Memory snapshot checksum mismatch');
 const memory=createIncidentMemory(snapshot.capacity);
 memory[restore](snapshot.entries.map(([key,v])=>[key,{count:v.count,state:v.state,...(v.contractKey?{contractKey:v.contractKey}:{}),...(v.witnessInput!==undefined?{witnessInput:v.witnessInput}:{})}]));
 return memory;
}
