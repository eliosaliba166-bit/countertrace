#!/usr/bin/env node
// Independent certificate checker: built-in SQLite only, no engine imports.
import fs from 'node:fs';
import crypto from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';

const fail=m=>{throw Error(m)};
try{
 const file=process.argv[2];if(!file)fail('Usage: node verify-certificate.mjs <certificate.json>');
 const raw=fs.readFileSync(file,'utf8');if(Buffer.byteLength(raw)>20000)fail('Certificate exceeds 20 KB');
 const c=JSON.parse(raw);if(c.schemaVersion!==1||!Array.isArray(c.probes)||!c.contract||!c.domain)fail('Unsupported certificate schema');
 const digest=crypto.createHash('sha256').update(c.expression).digest('hex');if(digest!==c.expressionSha256)fail('Expression hash mismatch');
 const integrity={schemaVersion:c.schemaVersion,contract:c.contract,expression:c.expression,expressionSha256:c.expressionSha256,probes:c.probes,budget:c.budget,domain:c.domain,verdict:c.verdict,notCovered:c.notCovered,engineVersion:c.engineVersion,traceChain:c.traceChain,riskMap:c.riskMap,policy:c.policy,policyHash:c.policyHash,...(c.snapshot?{snapshot:c.snapshot}:{})};
 const integrityDigest=crypto.createHash('sha256').update(JSON.stringify(integrity)).digest('hex');if(c.engineVersion!=='countertrace-1.0.0/node-sqlite'||c.integritySha256!==integrityDigest)fail('Certificate integrity or engine version mismatch');
 if(!c.policy||c.policy.default!=='deny'||c.policy.readOnlyByDefault!==true||!Array.isArray(c.policy.allowedTools)||!Array.isArray(c.policy.allowedSqlForms)||!Number.isInteger(c.policy.maxDomainSize)||!c.policy.budgetCaps||!Number.isFinite(c.policy.humanReviewRisk)||crypto.createHash('sha256').update(JSON.stringify(c.policy)).digest('hex')!==c.policyHash)fail('Receipt policy or policy hash mismatch');
 let previous='0'.repeat(64);if(!Array.isArray(c.traceChain))fail('Missing receipt hash chain');for(let i=0;i<c.traceChain.length;i++){const item=c.traceChain[i],hash=crypto.createHash('sha256').update(JSON.stringify({index:i,previousHash:previous,event:item.event})).digest('hex');if(item.index!==i||item.previousHash!==previous||item.hash!==hash)fail('Receipt hash chain mismatch');previous=hash;}
 if(!c.receipt?.payload||!c.receipt.signature||!c.receipt.publicKey||c.receipt.fingerprint!==crypto.createHash('sha256').update(c.receipt.publicKey).digest('hex'))fail('Missing or invalid Ed25519 receipt');
 const signed={...integrity,integritySha256:c.integritySha256};if(JSON.stringify(c.receipt.payload)!==JSON.stringify(signed))fail('Receipt payload does not match certificate');
 const publicKey=crypto.createPublicKey({key:Buffer.from(c.receipt.publicKey,'base64'),type:'spki',format:'der'});if(!crypto.verify(null,Buffer.from(JSON.stringify(c.receipt.payload)),publicKey,Buffer.from(c.receipt.signature,'base64')))fail('Ed25519 receipt signature mismatch');
 if(!Number.isInteger(c.budget)||c.budget<1||c.budget>16||c.probes.length>c.budget)fail('Invalid budget or probe count');
 const cols=c.domain.columns;if(!Array.isArray(cols)||cols.length<1||cols.length>2||cols.some(x=>!/^[a-z][a-z0-9_]{0,31}$/i.test(x))||new Set(cols).size!==cols.length)fail('Invalid domain columns');
 if(!Number.isInteger(c.domain.min)||!Number.isInteger(c.domain.max)||c.domain.min>c.domain.max)fail('Invalid domain bounds');
 if(JSON.stringify(c.contract.columns)!==JSON.stringify(cols)||c.contract.min!==c.domain.min||c.contract.max!==c.domain.max||typeof c.contract.expected!=='string')fail('Contract and domain disagree');
 const cuts=new Set([c.domain.min,c.domain.max+1]);for(const match of c.expression.matchAll(/\b\d+\b/g)){const n=Number(match[0]);if(n>=c.domain.min&&n<=c.domain.max){cuts.add(n);if(n+1<=c.domain.max)cuts.add(n+1);}}
 const sorted=[...cuts].sort((a,b)=>a-b),regions=[];for(let i=0;i<sorted.length-1;i++){const min=sorted[i],max=sorted[i+1]-1;if(min>max)continue;const values=new Set(c.probes.map(p=>p.inputs?.[cols[0]]).filter(v=>Number.isInteger(v)&&v>=min&&v<=max)),probes=values.size,size=max-min+1,status=probes===size?'exhausted':probes?'partly probed':'untouched',risk=size===1||min===c.domain.min||max===c.domain.max?'high':'medium';regions.push({id:`R${i+1}`,min,max,status,probes,size,risk});}const exhausted=regions.filter(x=>x.status==='exhausted').length,partlyProbed=regions.filter(x=>x.status==='partly probed').length,untouched=regions.filter(x=>x.status==='untouched').length;const coverage={regions,coverage:{total:regions.length,exhausted,partlyProbed,untouched,percent:regions.length?Math.round(100*(exhausted+partlyProbed)/regions.length):0}};if(JSON.stringify(coverage)!==JSON.stringify(c.riskMap))fail('Residual-risk map does not match recorded probes');
 const replace=s=>{if(typeof s!=='string'||s.length>20000)fail('Invalid expression');
  const identifiers=s.match(/[a-z_][a-z_0-9]*/gi)||[];for(const id of identifiers)if(!cols.includes(id.toLowerCase())&&!['case','when','then','else','end','floor','between','and','or','not'].includes(id.toLowerCase()))fail('Unsupported identifier '+id);
  if(/[^a-zA-Z0-9_\s()+*/%<>=.,-]/.test(s)||/[;]|--|\/\*/.test(s))fail('Unsupported expression token');
  return s.replace(/\b[a-z_][a-z_0-9]*\b/gi,t=>cols.includes(t.toLowerCase())?(t.toLowerCase()===cols[0].toLowerCase()?'a':'d'):t.toLowerCase());};
 const actual=replace(c.expression),expected=replace(c.contract.expected);const db=new DatabaseSync(':memory:');let found=false;
 try{const stmt=db.prepare(`select (${actual}) actual, (${expected}) expected from (select ? a, ? d)`);
  for(const p of c.probes){if(!p.inputs||cols.some(k=>!Number.isInteger(p.inputs[k])||p.inputs[k]<c.domain.min||p.inputs[k]>c.domain.max))fail('Probe input outside declared domain');
   const row=stmt.get(p.inputs[cols[0]],cols.length===2?p.inputs[cols[1]]:0);
   if(!Number.isSafeInteger(row.actual)||!Number.isSafeInteger(row.expected)||row.actual!==p.actual||row.expected!==p.expected)fail('Recorded probe result mismatch');
   if(row.actual!==row.expected)found=true;
  }
 }finally{db.close();}
 const verdict=found?'COUNTEREXAMPLE_FOUND':'VERIFIED_WITHIN_BOUNDS';if(verdict!==c.verdict)fail('Verdict does not match recorded results');
 console.log(JSON.stringify({valid:true,probes:c.probes.length,verdict,scope:'Recorded probes only',receipt:'verified by a separate checker',fingerprint:c.receipt.fingerprint,note:'Signature proves integrity of this file, not the identity of a person.'}));
}catch(e){console.error(String(e.message).slice(0,240));process.exitCode=1;}
