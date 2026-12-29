// Exercise the actual page script against the local HTTP server with a minimal DOM.
// This is a headless script integration check, not a rendering engine.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
class Element {
 constructor(tag='div'){this.tag=tag;this.children=[];this.style={};this.value='';this._text='';this.attributes={};}
 set textContent(v){this._text=String(v);this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent||'').join(' ');}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this._text='';this.children=nodes;}
 setAttribute(k,v){this.attributes[k]=v;}
 add(option){this.children.push(option);if(this.children.length===1)this.value=option.value;}
 click(){return this.onclick?.();}
 scrollIntoView(){}
 focus(){}
}
class Option extends Element{constructor(text,value){super('option');this.textContent=text;this.value=value;}}
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'0'],{stdio:['ignore','pipe','pipe']});
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Timeout')),5000);t.unref()})]);
 const base=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(base);
 const html=await readFile(new URL('./index.html',import.meta.url),'utf8');
 const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const elements=Object.fromEntries(['tickGroupsRun','tickGroupsResult','tickGroups','tickRun','tickResult','tickInputs','tickObserved','tickMin','tickMissing','judgeRun','judgeResult','contract','fault','go','report','records','audit','auditResult','customFields','scale','offset','min','max','presetOffset','presetAffine','presetUnknown','pipelineScenario','pipelineRun','pipelineResult','budgetRun','budgetResult','lineageInput','domainRun','domainResult','jaffleLineage','lineageExample','lineageRun','lineageResult','referenceRun','referenceResult','batchScenario','batchRun','batchResult','batchScale','batchOffset','batchRecords','batchAudit','batchAuditResult','pandasRun','pandasResult','pythonWitnessRun','pythonWitnessResult','pythonRepairRun','pythonRepairResult','numpyDivisor','numpyRun','numpyResult','isolatedTool','isolatedRun','isolatedResult','cohortScale','cohortOffset','cohortCsv','cohortExample','cohortRun','cohortResult'].map(id=>[id,new Element()]));
 for(const id of ['heroRun','guided-review','lineageFile','lineageCsv','lineageImport','lineageImportResult','aggregateRun','aggregateResult','aggregateAudit','aggregateInput','aggregateAuditResult','ordersCsv','paymentsCsv','outputsCsv','aggregateCsvAudit','aggregateCsvResult','ordersFile','paymentsFile','outputsFile','csvFileStatus','sumExample','sumInput','sumAudit','sumResult'])elements[id]=new Element();
 const document={getElementById:id=>elements[id],createElement:tag=>new Element(tag),createElementNS:(_,tag)=>new Element(tag)};
 const fetchLocal=(path,opts)=>fetch(base+path,opts);
 const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,30));}throw Error('UI state timeout');};
 runInNewContext(script,{document,Option,fetch:fetchLocal,console,Blob,URL,TextDecoder,setTimeout});
 await waitFor(()=>elements.report.textContent.includes('Candidate fault identified'));
 assert.equal(elements.contract.children.length,4);
 await elements.heroRun.click();assert.match(elements.judgeResult.textContent,/4\/4 final checks passed; 2 stages flagged/);
 elements.fault.value='nonlinear unknown';await elements.go.click();
 assert.match(elements.report.textContent,/Outside hypothesis set/);
 elements.fault.value='unlisted affine';await elements.go.click();
 assert.match(elements.report.textContent,/Affine deviation inferred/);
 elements.records.value='[{"input":0,"output":0},{"input":10,"output":18}]';
 await elements.audit.click();assert.match(elements.auditResult.textContent,/2 of 2 observations violate/);
 elements.contract.value='custom';elements.contract.onchange();assert.equal(elements.customFields.hidden,false);
 elements.scale.value='3';elements.offset.value='7';elements.min.value='-10';elements.max.value='40';
 elements.fault.value='missing offset';await elements.go.click();assert.match(elements.report.textContent,/Candidate fault identified/);
 elements.records.value='invalid';await elements.audit.click();assert.match(elements.auditResult.textContent,/Error:/);
 await elements.domainRun.click();assert.match(elements.domainResult.textContent,/6,002 grid values checked · 6,010 tool calls/);
 await elements.lineageExample.click();assert.match(elements.lineageResult.textContent,/Example loaded/);
 await elements.lineageRun.click();assert.match(elements.lineageResult.textContent,/First observed divergence · Convert units/);
 elements.lineageCsv.value='stage_order,stage,id,input,output,scale,offset\n1,Convert,001,10,25,2,0\n2,Adjust,001,25,28,1,8';
 await elements.lineageImport.click();assert.match(elements.lineageImportResult.textContent,/Loaded 2 stage/);
 await elements.lineageRun.click();assert.match(elements.lineageResult.textContent,/First observed divergence · Convert/);
 await elements.jaffleLineage.click();assert.match(elements.lineageResult.textContent,/Jaffle SQL records loaded/);
 await elements.lineageRun.click();assert.match(elements.lineageResult.textContent,/First observed divergence · Upstream staging SQL/);assert.match(elements.lineageResult.textContent,/Upstream staging SQL · review/);
 await elements.budgetRun.click();assert.match(elements.budgetResult.textContent,/Budgeted 18 calls · full 24 calls/);assert.match(elements.budgetResult.textContent,/Early-exit 20 calls/);
 await elements.pipelineRun.click();assert.match(elements.pipelineResult.textContent,/0 of 4 final holdouts fail · 2 suspect stages/);
 elements.pipelineScenario.value='nonlinear export';await elements.pipelineRun.click();assert.match(elements.pipelineResult.textContent,/No complete repair preview/);
 const [major,minor]=process.versions.node.split('.').map(Number);
 if(major>22||(major===22&&minor>=13)){
  await elements.judgeRun.click();
  assert.match(elements.judgeResult.textContent,/2 stages flagged/);
  assert.match(elements.judgeResult.textContent,/timeout → done/);
  await elements.referenceRun.click();assert.match(elements.referenceResult.textContent,/113 upstream seed rows/);
  await elements.aggregateRun.click();assert.match(elements.aggregateResult.textContent,/113 payments → 99 orders/);
  assert.match(elements.aggregateResult.textContent,/global total matches · 2 order totals fail/);
  elements.aggregateInput.value=JSON.stringify({orders:['A'],payments:[],outputs:[{id:'A',total:null,
   methods:{credit_card:null,coupon:null,bank_transfer:null,gift_card:null}}]});
  await elements.aggregateAudit.click();assert.match(elements.aggregateAuditResult.textContent,/0 total violations/);
  elements.ordersCsv.value='id\nA\nB\nC';
  elements.paymentsCsv.value='id,order_id,payment_method,cents\np1,A,credit_card,1000\np2,B,coupon,500';
  elements.outputsCsv.value='order_id,amount,credit_card_amount,coupon_amount,bank_transfer_amount,gift_card_amount\nA,11,10,0,0,0\nB,4,0,5,0,0\nC,,,,,';
  await elements.aggregateCsvAudit.click();
  assert.match(elements.aggregateCsvResult.textContent,/2 total violations/);
  assert.match(elements.aggregateCsvResult.textContent,/Global total matches/);
  elements.ordersCsv.value='bad';await elements.aggregateCsvAudit.click();
  assert.match(elements.aggregateCsvResult.textContent,/Error:/);
  elements.ordersFile.files=[{size:4,arrayBuffer:async()=>Uint8Array.from(Buffer.from('id\nA')).buffer}];
  await elements.ordersFile.onchange();assert.equal(elements.ordersCsv.value,'id\nA');
  elements.ordersFile.files=[{size:2,arrayBuffer:async()=>Uint8Array.from([255,255]).buffer}];
  await elements.ordersFile.onchange();assert.equal(elements.ordersCsv.value,'');
  assert.match(elements.csvFileStatus.textContent,/Could not load/);
  await elements.sumExample.click();await elements.sumAudit.click();
  assert.match(elements.sumResult.textContent,/Matching totals conceal contribution issues/);
 }
 elements.tickInputs.value='9007199254740993, 0';elements.tickObserved.value='9007199254740992';elements.tickMin.value='0';
 await elements.tickRun.click();assert.match(elements.tickResult.textContent,/Expected 9007199254740993 ns/);
 elements.tickGroups.value=JSON.stringify({groups:[{id:'a',ticks:['3'],observed:'2'},{id:'b',ticks:['3'],observed:'4'}]});
 await elements.tickGroupsRun.click();assert.match(elements.tickGroupsResult.textContent,/Grand total matches/);
 await elements.batchRun.click();assert.match(elements.batchResult.textContent,/Context-dependent behavior observed/);
 elements.batchScenario.value='clean';await elements.batchRun.click();assert.match(elements.batchResult.textContent,/Sampled behavior matches contract/);
 elements.batchScenario.value='mixed-unit fixture';await elements.batchRun.click();assert.match(elements.batchResult.textContent,/Reduced reproducer/);
 elements.batchScale.value='60';elements.batchOffset.value='0';
 elements.batchRecords.value='[{"inputs":[0.5,2],"outputs":[30,0.00000012]},{"inputs":[2],"outputs":[120]}]';
 await elements.batchAudit.click();assert.match(elements.batchAuditResult.textContent,/Context-dependent behavior observed/);
 elements.batchRecords.value='invalid';await elements.batchAudit.click();assert.match(elements.batchAuditResult.textContent,/Error:/);
 await elements.pythonRepairRun.click();assert.match(elements.pythonRepairResult.textContent,/Repair decision · review/);
 await elements.pythonWitnessRun.click();assert.match(elements.pythonWitnessResult.textContent,/Reduced batch/);
 await elements.pandasRun.click();assert.match(elements.pandasResult.textContent,/recorded run/);
 elements.numpyDivisor.value='2';
 await elements.numpyRun.click();assert.match(elements.numpyResult.textContent,/recorded local run/);
 assert.match(elements.numpyResult.textContent,/Recorded diagnostic agent/);
 elements.isolatedTool.value='hang';await elements.isolatedRun.click();
 assert.match(elements.isolatedResult.textContent,/Worker · timeout/);
 elements.isolatedTool.value='correct';await elements.isolatedRun.click();
 assert.match(elements.isolatedResult.textContent,/Agent · complete/);
 elements.cohortScale.value='1';elements.cohortOffset.value='0';
 elements.cohortCsv.value='group,input,output\nA,10,11\nB,10,9';
 await elements.cohortRun.click();
 assert.match(elements.cohortResult.textContent,/overall sum matches while individual rows fail/);
 await elements.cohortExample.click();
 assert.match(elements.cohortResult.textContent,/Jaffle example loaded/);
 await elements.cohortRun.click();
 assert.match(elements.cohortResult.textContent,/68 of 113 rows violate/);
 console.log('Headless page-script integration passed: diagnosis, audit, custom contracts and pipeline scenarios.');
}finally{child.kill();}
