import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const [modulePath,chrome,save]=process.argv.slice(2);
if(!modulePath||!chrome)throw Error('Pass installed Playwright and Chromium paths');
const {chromium}=createRequire(import.meta.url)(modulePath);
const child=spawn(process.execPath,[fileURLToPath(new URL('./showcase-server.mjs',import.meta.url))],
 {env:{PORT:'0'},stdio:['ignore','pipe','pipe']});
let browser;
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Startup failed');}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),8000);t.unref();})]);
 const port=Number(String(chunk).match(/port (\d+)/)?.[1]);assert.ok(port);
 const url='http://127.0.0.1:'+port;
 browser=await chromium.launch({executablePath:chrome,headless:true});
 const checks=[];
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const page=await browser.newPage({viewport}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.request().url().startsWith(url+'/')?route.continue():route.abort());
  await page.goto(url);
  await page.getByRole('button',{name:'Run incident review'}).click();
  await page.getByText('Rollback restored 98 original violations. Human approval required.').waitFor();
  assert.equal(await page.locator('.card').count(),3);
  assert.equal(await page.getByRole('img',{name:'Affected orders 98 of 99'}).count(),1);
  assert.equal(await page.getByRole('img',{name:'Matching holdouts 37 of 37'}).count(),1);
  await page.getByText('Inspect decision evidence').click();
  await page.getByRole('table',{name:'Candidate results on training rows'}).waitFor();
  assert.equal(await page.getByRole('row').count(),4);
  await page.getByText('Inspect decision evidence').click();
  if(save==='--save'&&viewport.width===1440)
   await page.screenshot({path:fileURLToPath(new URL('./showcase-preview.png',import.meta.url))});
  await page.locator('#scenario').selectOption('conditional');
  await page.getByRole('button',{name:'Run incident review'}).click();
  await page.getByText('Review the unsupported SQL change manually.').waitFor();
  await page.getByText('Inspect decision evidence').click();
  assert.equal(await page.getByRole('table').count(),0);
  await page.locator('#scenario').selectOption('healthy');
  await page.getByRole('button',{name:'Run incident review'}).click();
  await page.getByText('Sampled contracts match. No correction proposed.').waitFor();
  const width=await page.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
  assert.ok(width.document<=width.viewport+1);assert.deepEqual(errors,[]);
  checks.push({viewport,width,errors,incidentRendered:true});await page.close();
 }
 const evidence={scope:'Local headless Chromium showcase checks. No container or public deployment tested.',
  browser:browser.version(),checks};
 console.log(JSON.stringify(evidence,null,2));
 if(save==='--save')await writeFile(new URL('./SHOWCASE-RENDER-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
}finally{if(browser)await browser.close();child.kill();}
