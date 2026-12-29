import crypto from 'node:crypto';
import {verify} from './countertrace-api.mjs';

function sha(value){return crypto.createHash('sha256').update(String(value)).digest('hex');}
export function detectWitnessSpecialCase(sql,witness){
 if(!witness?.inputs||!Number.isFinite(witness.expected))return null;
 const values=Object.values(witness.inputs).map(Number);if(values.some(x=>!Number.isFinite(x)))return null;
 const branches=[...String(sql).matchAll(/case\s+when\s+([\s\S]*?)\s+then\s+(-?\d+(?:\.\d+)?)/gi)];
 for(const branch of branches){const condition=branch[1],then=Number(branch[2]);if(then===witness.expected&&values.every(value=>new RegExp(`(?:^|\\D)${value}(?:\\D|$)`).test(condition)))return {kind:'witness-literal-branch',condition:condition.trim(),returned:then,copiedInputs:witness.inputs};}
 return null;
}
export function makeHoldoutProbes(contract,witness,{seed=crypto.randomInt(1,0x7fffffff),count=12}={}){
 if(!Number.isInteger(seed)||seed<1||seed>0x7fffffff||!Number.isInteger(count)||count<4||count>16)throw Error('Invalid hidden holdout options');
 const columns=contract.columns;if(!Array.isArray(columns)||!columns.length||columns.length>2||!Number.isInteger(contract.min)||!Number.isInteger(contract.max))throw Error('Holdout requires one or two bounded integer columns');
 let state=seed>>>0;const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};const seen=new Set(),probes=[];
 const add=values=>{const key=JSON.stringify(values);if(seen.has(key)||columns.some((_,i)=>values[i]===Number(witness?.inputs?.[columns[i]])))return;seen.add(key);probes.push(values);};
 const anchor=columns.map(k=>Number(witness?.inputs?.[k]??Math.floor((contract.min+contract.max)/2)));
 for(const delta of [-7,-3,-2,-1,1,2,3,7]){const near=anchor.map(x=>Math.max(contract.min,Math.min(contract.max,x+delta)));if(near.every((v,i)=>v===anchor[i]))continue;add(near);if(probes.length>=count)break;}
 while(probes.length<count){add(columns.map(()=>contract.min+Math.floor(next()*(contract.max-contract.min+1))));if(seen.size>count*20)break;}
 return probes.slice(0,count).map(values=>[values[0],values[1]??0]);
}
export async function verifyRepairHoldout({sql,contract,witness,seed,count=12}){
 const pattern=detectWitnessSpecialCase(sql,witness),probesOverride=makeHoldoutProbes(contract,witness,{seed,count});
 const witnessCheck=await verify({sql,contract,budget:1,probesOverride:[[witness.inputs[contract.columns[0]],witness.inputs[contract.columns[1]]??0]]});
 const check=await verify({sql,contract,budget:Math.min(16,probesOverride.length),probesOverride});
 const failed=check.verdict==='COUNTEREXAMPLE_FOUND';
 const witnessFailed=witnessCheck.verdict==='COUNTEREXAMPLE_FOUND';
 return {verdict:pattern||failed?'REPAIR_OVERFITS':witnessFailed?'REPAIR_FAILED':'REPAIR_PASSES_HOLDOUT',reason:pattern?'Literal branch copies counterexample inputs and output.':failed?'Candidate fails an undisclosed hold-out probe.':witnessFailed?'Candidate still fails the original counterexample.':'Candidate clears the witness and all undisclosed hold-out probes.',pattern,witnessCounterexample:witnessCheck.result.witness??null,holdoutCount:check.observations,probesUsed:(witnessCheck.observations??0)+(check.observations??0),holdoutCounterexample:check.result.witness??null,holdoutSeedSha256:sha(seed),scope:'Seed is not returned; probes are drawn near and far from the supplied witness.'};
}
