import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
// Optional local Playwright package and Chromium executable. No downloads.
const [modulePath,executablePath]=process.argv.slice(2);
if(!modulePath||!executablePath)throw Error('Pass an installed Playwright module path and Chromium executable path');
const require=createRequire(import.meta.url);
const {chromium}=require(modulePath);
const child=spawn(process.execPath,[fileURLToPath(new URL('./server.mjs',import.meta.url)),'0'],
 {stdio:['ignore','pipe','pipe']});
let browser;
const results=[];
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited')}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),5000);t.unref()})]);
 const url=String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];assert.ok(url);
 browser=await chromium.launch({executablePath,headless:true});
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
  await page.goto(url+'/');
  await page.locator('#contract option').first().waitFor({state:'attached'});
  assert.ok(await page.getByRole('heading',{name:'Semantic drift lab'}).isVisible());
  await page.getByText('Open tick audit',{exact:true}).click();
  await page.locator('#tickRun').click();
  await page.locator('#tickResult').getByText('Expected 9007199254740993 ns · observed 9007199254740992 ns').waitFor();
  await page.locator('#tickObserved').fill('9007199254740993');
  await page.locator('#tickRun').click();
  await page.locator('#tickResult').getByText('Exact sum audit · complete').waitFor();
  await page.getByText('Compare recorded group totals',{exact:true}).click();
  await page.locator('#tickGroupsRun').click();
  await page.locator('#tickGroupsResult').getByText('Grand total matches').waitFor();
  assert.match(await page.locator('#tickGroupsResult').innerText(),/2 group discrepancies/);
  await page.locator('#heroRun').click();
  await page.locator('#judgeResult').getByText('03 · Tool recovery').waitFor();
  await page.locator('#judgeResult').getByText('One incident · payment scale drift').waitFor();
  await page.locator('#judgeResult').getByText('Sandbox rolled back',{exact:false}).waitFor();
  assert.equal(await page.locator('#judgeResult .judge-step').count(),3);
  assert.match(await page.locator('#judgeResult').innerText(),/4\/4 final checks passed; 2 stages flagged/);
  const syntheticTrace=page.locator('#judgeResult .causal-trace').nth(1);
  assert.equal(await syntheticTrace.locator('.causal-node.drift').count(),2);
  assert.equal(await syntheticTrace.locator('.causal-node').count(),3);
  await page.locator('#judgeResult').getByText('How the errors cancel').waitFor();
  assert.match(await syntheticTrace.locator('.causal-outcome').innerText(),/Final output .* expected /);
  if(process.env.COUNTERTRACE_SAVE_RENDER_EVIDENCE==='1'&&viewport.width===1440)
   await page.locator('.judge-path').screenshot({path:fileURLToPath(new URL('./causal-preview.png',import.meta.url))});
  await page.locator('#presetOffset').click();
  await page.locator('#report .status').waitFor();
  if(process.env.COUNTERTRACE_SAVE_RENDER_EVIDENCE==='1'&&viewport.width===1440){
   await page.evaluate(()=>window.scrollTo(0,0));
   await page.screenshot({path:fileURLToPath(new URL('./ui-preview.png',import.meta.url))});
  }
  const memoryText=await page.locator('#report').getByText('Local incident memory',{exact:false}).innerText();
  const count=Number(memoryText.match(/memory · (\d+) occurrence/)?.[1]);
  assert.ok(count>=1);
  await page.locator('#presetOffset').click();
  await page.locator('#report').getByText('Local incident memory · '+(count+1)+' occurrence(s)',{exact:false}).waitFor();
  await page.locator('#pipelineRun').click();
  await page.locator('#pipelineResult .stage-card').first().waitFor();
  await page.locator('#lineageExample').click();
  await page.locator('#lineageRun').click();
  await page.locator('#lineageResult').getByText('First observed divergence · Convert units').waitFor();
  await page.getByText('Import a pipeline CSV',{exact:true}).click();
  await page.locator('#lineageFile').setInputFiles({name:'example.csv',mimeType:'text/csv',
   buffer:Buffer.from('stage_order,stage,id,input,output,scale,offset\n1,Convert,001,10,25,2,0\n2,Adjust,001,25,28,1,8')});
  await page.locator('#lineageImportResult').getByText('File loaded. Review the CSV before importing.').waitFor();
  await page.locator('#lineageImport').click();
  await page.locator('#lineageImportResult').getByText('Loaded 2 stage(s) into the editor.').waitFor();
  await page.locator('#lineageRun').click();
  await page.locator('#lineageResult').getByText('First observed divergence · Convert').waitFor();
  await page.locator('#domainRun').click();
  await page.locator('#domainResult').getByText('6,002 grid values checked · 6,010 tool calls').waitFor();
  await page.locator('#jaffleLineage').click();
  await page.locator('#lineageResult').getByText('Jaffle SQL records loaded with simulated downstream errors.').waitFor();
  await page.locator('#lineageRun').click();
  await page.locator('#lineageResult').getByText('First observed divergence · Upstream staging SQL').waitFor();
  await page.locator('#lineageResult').getByText('Upstream staging SQL · review').waitFor();
  await page.locator('#budgetRun').click();
  await page.locator('#budgetResult').getByText('Budgeted 18 calls · full 24 calls').waitFor();
  await page.locator('#budgetResult').getByText('Early-exit 20 calls · 2 observed violations').waitFor();
  await page.locator('#batchAudit').click();
  await page.locator('#batchAuditResult .status').waitFor();
  await page.locator('#batchAuditResult').getByText('Arbiter · review',{exact:false}).waitFor();
  await page.locator('#batchScenario').selectOption('mixed-unit fixture');
  await page.locator('#batchRun').click();
  await page.locator('#batchResult .witness-card').waitFor();
  await page.locator('#cohortExample').click();
  await page.locator('#cohortResult').getByText('Jaffle example loaded.',{exact:false}).waitFor();
  await page.locator('#cohortRun').click();
  await page.locator('#cohortResult').getByText('68 of 113 rows violate the contract').waitFor();
  await page.locator('#cohortResult').getByText('The overall sum matches while individual rows fail.').waitFor();
  await page.locator('#cohortResult').getByText('Review only · corrected output',{exact:false}).first().waitFor();
  await page.locator('#numpyRun').click();
  await page.locator('#numpyResult').getByText('NumPy ',{exact:false}).waitFor();
  await page.locator('#pythonWitnessRun').click();
  await page.locator('#pythonWitnessResult').getByText('Reduced batch',{exact:false}).waitFor();
  await page.locator('#pythonRepairRun').click();
  await page.locator('#pythonRepairResult').getByText('Repair decision · review').waitFor();
  await page.locator('#pythonRepairResult').getByText('Vector candidate · review',{exact:false}).waitFor();
  await page.locator('#pythonRepairResult').getByText('Recorded 10000-row median',{exact:false}).waitFor();
  await page.locator('#aggregateRun').click();
  await page.locator('#aggregateResult').getByText('global total matches · 2 order totals fail',{exact:false}).waitFor();
  await page.getByText('Audit your own order aggregates',{exact:true}).click();
  await page.locator('#aggregateAudit').click();
  await page.locator('#aggregateAuditResult').getByText('2 total violations · 0 method violations · 2 affected orders').waitFor();
  await page.locator('#aggregateInput').fill(JSON.stringify({orders:['A'],
   payments:[{id:'P',orderId:'missing',method:'other',cents:1}],
   outputs:[{id:'A',total:null,methods:{credit_card:null,coupon:null,bank_transfer:null,gift_card:null}}]}));
  await page.locator('#aggregateAudit').click();
  await page.locator('#aggregateAuditResult').getByText('"kind":"orphan payment"',{exact:false}).waitFor();
  await page.locator('#isolatedTool').selectOption('hang');
  await page.locator('#isolatedRun').click();
  await page.locator('#isolatedResult').getByText('Worker · timeout').waitFor();
  await page.locator('#isolatedTool').selectOption('correct');
  await page.locator('#isolatedRun').click();
  await page.locator('#isolatedResult').getByText('Worker · done').waitFor();
  const [major,minor]=process.versions.node.split('.').map(Number);
  if(major>22||(major===22&&minor>=13)){
   await page.locator('#isolatedTool').selectOption('jaffle scale mutation');
   await page.locator('#isolatedRun').click();
   await page.locator('#isolatedResult').getByText('Agent · review',{exact:false}).waitFor();
  }
  const layout=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth,
   body:document.body.scrollWidth,heading:document.querySelector('h1').getBoundingClientRect().toJSON()}));
  assert.ok(layout.document<=layout.viewport+1&&layout.body<=layout.viewport+1,
   'Horizontal overflow '+JSON.stringify(layout));
  assert.deepEqual(errors,[]);
  const nav=page.locator('.section-nav a');
  await nav.first().focus();await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.textContent),await nav.nth(1).textContent());
  results.push({viewport,layout,errors,keyboardTab:true,flows:['guided live review','SQL candidate replay and rollback','causal trace','diagnosis','incident recurrence','pipeline','finite-grid verification','recorded lineage','local CSV file import','many-to-one SQL audit','recorded batch','reduced witness','group audit','exact tick audit','exact group totals','recorded NumPy evidence','worker timeout and recovery',...(major>22||(major===22&&minor>=13)?['isolated SQL']:[])]});
  await page.close();
 }
 const evidence={browserVersion:browser.version(),scope:'Headless Chromium layout and interaction checks at two viewport sizes. Does not establish full accessibility or visual quality.',results};
 console.log(JSON.stringify(evidence,null,2));
 if(process.env.COUNTERTRACE_SAVE_RENDER_EVIDENCE==='1')
  await writeFile(new URL('./RENDER-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
}finally{
 if(browser)await browser.close();
 child.kill();
}
