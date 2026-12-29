import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseCsv,auditCohorts} from './cohort-audit.mjs';
import {openJaffleTool} from './jaffle-tool.mjs';
import assert from 'node:assert/strict';
const bytes=await readFile(new URL('./vendor/jaffle-shop/seeds-raw_payments.csv',import.meta.url));
assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),
 'a587baab5955d158a8892e0f79c3ace43d372828');
const [header,...rows]=parseCsv(bytes.toString('utf8'));
assert.deepEqual(header,['id','order_id','payment_method','amount']);
const counts=new Map();
for(const row of rows)counts.set(row[2],(counts.get(row[2])??0)+1);
assert.ok(counts.get('credit_card')&&counts.get('coupon'));
const tool=await openJaffleTool('jaffle upstream');
try{
 const clean=rows.map(r=>({group:r[2],input:Number(r[3]),output:tool.observe(Number(r[3]))}));
 // Inject offset errors whose aggregate cancels across the two groups.
 const altered=clean.map(r=>({...r,output:Number((r.output+
  (r.group==='credit_card'?counts.get('coupon')/100:r.group==='coupon'?-counts.get('credit_card')/100:0)).toFixed(2))}));
 const contract={scale:.01,offset:0},baseline=auditCohorts(clean,contract),result=auditCohorts(altered,contract);
 assert.equal(baseline.global.violations,0);
 assert.ok(result.aggregateMasksViolations);
 assert.deepEqual(result.groups.filter(g=>g.violations).map(g=>g.group).sort(),['coupon','credit_card']);
 assert.ok(result.groups.filter(g=>g.violations).every(g=>g.repairPreview.state==='review'&&
  g.repairPreview.corrected===g.repairPreview.holdoutRows));
 const evidence={scope:'Vendored Jaffle seed and upstream SQL executed in SQLite. Group offsets are synthetic local mutations.',
  source:'https://github.com/dbt-labs/jaffle_shop_duckdb',baseline,result,
  comparison:'A global sum check passes. A pointwise check detects violations. Group summaries localize them.'};
 console.log(JSON.stringify(evidence,null,2));
 if(process.argv.includes('--save')){
  await writeFile(new URL('./COHORT-EVIDENCE.json',import.meta.url),JSON.stringify(evidence,null,2)+'\n');
  const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
  const csv=['group,input,output',...altered.map(r=>[quote(r.group),r.input,r.output].join(','))].join('\n')+'\n';
  await writeFile(new URL('./cohort-example.csv',import.meta.url),csv);
 }
}finally{tool.close();}
