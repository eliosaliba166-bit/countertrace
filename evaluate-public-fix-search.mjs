import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {scenarios,dataset} from './public-fix-search.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url)),sha=b=>createHash('sha256').update(b).digest('hex');
const sources=['evaluate-public-fix-search.mjs','public-fix-search.mjs','PUBLIC-FIX-PATCHES.json','STRIPE-APACHE-LICENSE.txt'];
const plan={scope:'Generated-row differential search over minimal authored reconstructions of public fixes.',
 sources:Object.fromEntries(sources.map(n=>[n,sha(read(n))])),budget:8,trials:50};
const freeze=new URL('PUBLIC-FIX-SEARCH-FREEZE.json',import.meta.url);
if(process.argv.includes('--freeze')){writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);}
if(!process.argv.includes('--run')&&!process.argv.includes('--verify'))throw Error('Use --freeze, --run or --verify');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
const db=new DatabaseSync(':memory:');
db.exec('create table t(id integer,src integer,a integer,b integer,c integer,kind text); create table u(id integer,src integer,a integer,b integer,c integer,kind text)');
const insert={t:db.prepare('insert into t values(?,?,?,?,?,?)'),u:db.prepare('insert into u values(?,?,?,?,?,?)')};
function load(data){
 db.exec('delete from t; delete from u;');
 for(const table of ['t','u'])for(const r of data[table])insert[table].run(r.id,r.src,r.a,r.b,r.c,r.kind);
}
const equal=(a,b)=>Math.abs(a-b)<1e-8;
const rows=[];
for(const s of scenarios){
 const before=db.prepare(s.before),after=db.prepare(s.after);
 function check(data){
  if(!data.t.length)return null;
  load(data);
  const old=Object.values(before.get())[0]??0,fixed=Object.values(after.get())[0]??0,expected=s.expected(data.t,data.u);
  if(!equal(fixed,expected))throw Error('Reconstruction contract mismatch '+s.id+' '+JSON.stringify({data,fixed,expected}));
  return equal(old,expected)?null:{old,fixed,expected};
 }
 function minimize(data){
  let result=structuredClone(data);
  for(const table of ['u','t'])for(let i=result[table].length-1;i>=0;i--){
   const trial=structuredClone(result);trial[table].splice(i,1);
   if(check(trial))result=trial;
  }
  return {data:result,values:check(result)};
 }
 const methods={};
 for(const [name,edge] of [['uniform',false],['edge-biased',true]]){
  let hits=0,attempts=0,example=null;
  for(let trial=0;trial<50;trial++){
   for(let i=0;i<8;i++){
    const seed=(Math.imul(trial+1,2654435761)+Math.imul(i+1,104729))>>>0;
    const data=dataset(seed,edge);attempts++;
    if(check(data)){hits++;if(!example)example=minimize(data);break;}
   }
  }
  methods[name]={hits,trials:50,attempts,example};
 }
 rows.push({id:s.id,source:'https://github.com/fivetran/'+s.repo+'/pull/'+s.pr,description:s.description,methods});
}
db.close();
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),
 limitations:'Schemas and contracts are authored behavioral reductions. Search does not infer upstream SQL or prove production impact. PRs 87 and 152 overlap in null handling. Both generators use declared domain assumptions.',
 rows};
const out=new URL('PUBLIC-FIX-SEARCH-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--run'))writeFileSync(out,data,{flag:'wx'});
else if(readFileSync(out,'utf8')!==data)throw Error('Public fix search replay differs');
console.log(JSON.stringify(rows.map(r=>({id:r.id,uniform:r.methods.uniform.hits,edge:r.methods['edge-biased'].hits}))));
