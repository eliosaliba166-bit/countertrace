import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {studyPlan} from './study.mjs';
const [modulePath,chrome]=process.argv.slice(2);
if(!modulePath||!chrome)throw Error('Pass installed Playwright and Chromium paths');
const {chromium}=createRequire(import.meta.url)(modulePath);
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'0'],
 {stdio:['ignore','pipe','pipe']});
let browser;
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref();})]);
 const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(url);
 browser=await chromium.launch({executablePath:chrome,headless:true});
 const checks=[];
 for(const order of [0,1,2]){
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];let scoreRequests=0;page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().endsWith('/study-score'))scoreRequests++;});
  await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
  await page.goto(url+'/study');await page.locator('#order').selectOption(String(order));
  await page.locator('#start').click();await page.locator('#task').waitFor();
  const plan=studyPlan(order);
  for(const [index,item] of plan.entries()){
   const groups=item.records?[...new Set(item.records.filter(r=>
    r.output!==item.contract.scale*r.input+item.contract.offset).map(r=>r.group))]:
    (item.sql??item.audit.groups).filter(g=>g.violations).map(g=>g.group);
   for(const group of groups)await page.locator('#groups input').evaluateAll((nodes,g)=>{
    const box=nodes.find(n=>n.value===g);if(!box)throw Error('Missing group');box.click();
   },group);
   await page.locator('#decision').selectOption(groups.length?'review':'complete');
   await page.locator('#next').click();
   if(index<plan.length-1){await page.locator('#progress').getByText('Task '+(index+2)+' / 12',{exact:true}).waitFor();assert.equal(scoreRequests,0);}
  }
  await page.locator('#finish').waitFor();assert.equal(scoreRequests,1);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
  const stream=await download.createReadStream();let json='';
  for await(const chunk of stream)json+=chunk.toString();
  const result=JSON.parse(json);assert.equal(result.answers.length,12);
  assert.ok(result.answers.every(a=>a.correct));assert.deepEqual(errors,[]);
  checks.push({order,automatedAnswers:12,correct:12,scoreRequests,downloadVerified:true,errors});await page.close();
 }
 const evidence={scope:'Automated browser flow using known fixture answers. No human study has been conducted.',checks};
 console.log(JSON.stringify(evidence,null,2));
 if(process.argv.includes('--save'))await writeFile(new URL('./STUDY-UI-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
}finally{if(browser)await browser.close();child.kill();}
