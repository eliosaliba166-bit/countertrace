import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fixtures} from './stripe-fix-fixtures.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const sources=JSON.parse(read('STRIPE-FIX-SOURCES.json'));
const names=['evaluate-stripe-fixes.mjs','stripe-fix-fixtures.mjs','STRIPE-FIX-SOURCES.json','STRIPE-APACHE-LICENSE.txt'];
const plan={scope:'Behavioral reconstructions of merged public fixes. Synthetic rows, not production data.',
 sources:Object.fromEntries(names.map(n=>[n,sha(read(n))])),fixturesSha256:sha(JSON.stringify(fixtures))};
const freeze=new URL('STRIPE-FIX-FREEZE.json',import.meta.url);
if(process.argv[2]==='--freeze'){writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);}
if(!['--run','--verify'].includes(process.argv[2]))throw Error('Pass --freeze, --run or --verify');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
const rows=[];
for(const f of fixtures){
 const source=sources.entries.find(e=>e.pr===f.pr&&e.path===f.path);
 if(!source||!source.patch)throw Error('Missing source evidence '+f.id);
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(f.setup);
  const query=sql=>db.prepare(sql).all().map(r=>({...r}));
  const before=query(f.before),after=query(f.after);
  const equal=(a,b)=>a.length===b.length&&a.every((r,i)=>Object.keys(r).every(k=>
   typeof r[k]==='number'&&typeof b[i][k]==='number'?Math.abs(r[k]-b[i][k])<1e-9:r[k]===b[i][k]));
  if(equal(before,f.expected)||!equal(after,f.expected))throw Error('Invalid reconstruction '+f.id);
  rows.push({id:f.id,pr:f.pr,path:f.path,source:source.url,before,after,expected:f.expected,
   beforeMatches:false,afterMatches:true});
 }finally{db.close();}
}
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),rows,
 limits:'Two cases share PR 171. These tests do not run the full dbt models or establish real operator benefit.'};
const out=new URL('STRIPE-FIX-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv[2]==='--run')writeFileSync(out,data,{flag:'wx'});
else if(readFileSync(out,'utf8')!==data)throw Error('Study replay differs');
console.log('Verified '+rows.length+' reconstructed cases from '+new Set(rows.map(r=>r.pr)).size+' merged PRs');
