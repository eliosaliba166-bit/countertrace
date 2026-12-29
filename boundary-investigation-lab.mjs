import {DatabaseSync} from 'node:sqlite';
import {investigateBoundaries} from './boundary-investigator.mjs';

export const cases=['clean','stage-a-scale','stage-b-drop','mart-a-scale','mart-b-duplicate',
 'compensating','two-faults','invalid-source'];
const ids=['test.lab.raw_a','test.lab.raw_b','test.lab.a_mart','test.lab.b_mart'];
const endpoints=[['source.lab.raw','model.lab.a'],['source.lab.raw','model.lab.b'],
 ['model.lab.a','model.lab.mart'],['model.lab.b','model.lab.mart']];
const contract={version:1,boundaries:ids.map((test,i)=>({test,upstream:endpoints[i][0],downstream:endpoints[i][1],
 priority:[4,3,5,5][i],cost:[2,2,1,1][i]}))};
const nodes={};
for(const [id,type,deps] of [
 ['source.lab.raw','source',[]],['model.lab.a','model',['source.lab.raw']],
 ['model.lab.b','model',['source.lab.raw']],['model.lab.mart','model',['model.lab.a','model.lab.b']],
 ...ids.map((id,i)=>[id,'test',endpoints[i]]),
 ['test.lab.valid','test',['source.lab.raw']],['test.lab.end_to_end','test',['source.lab.raw','model.lab.mart']]])
 nodes[id]={resource_type:type,depends_on:{nodes:deps}};
const manifest={metadata:{invocation_id:'incident'},nodes};
export function createBoundaryLab(scenario){
 if(!cases.includes(scenario))throw Error('Unknown scenario');
 const db=new DatabaseSync(':memory:');
 db.exec('create table raw(id integer,branch text,cents integer);create table a(id integer,cents integer);'+
  'create table b(id integer,cents integer);create table mart(id integer,branch text,cents integer)');
 const insert=db.prepare('insert into raw values(?,?,?)');
 for(let i=1;i<=8;i++)insert.run(i,i%2?'a':'b',scenario==='invalid-source'&&i===1?-1:i*125);
 db.exec('insert into a select id,cents from raw where branch=\'a\';insert into b select id,cents from raw where branch=\'b\'');
 if(['stage-a-scale','compensating','two-faults'].includes(scenario))db.exec('update a set cents=cents*10');
 if(['stage-b-drop','two-faults'].includes(scenario))db.exec('delete from b where id=2');
 db.exec("insert into mart select id,'a',cents from a;insert into mart select id,'b',cents from b");
 if(scenario==='mart-a-scale')db.exec("update mart set cents=cents*10 where branch='a'");
 if(scenario==='mart-b-duplicate')db.exec("insert into mart select * from mart where branch='b' and id=2");
 if(scenario==='compensating')db.exec("update mart set cents=cents/10 where branch='a'");
 const raw=branch=>`select id,cents,count(*) n from raw ${branch?"where branch='"+branch+"'":''} group by id,cents`;
 const stage=t=>`select id,cents,count(*) n from ${t} group by id,cents`;
 const mart=branch=>`select id,cents,count(*) n from mart where branch='${branch}' group by id,cents`;
 const martAll='select id,branch,cents,count(*) n from mart group by id,branch,cents';
 const rawAll='select id,branch,cents,count(*) n from raw group by id,branch,cents';
 const queries=Object.fromEntries(ids.map((id,i)=>[id,[[raw('a'),stage('a')],[raw('b'),stage('b')],
  [stage('a'),mart('a')],[stage('b'),mart('b')]][i]]));
 const equal=([a,b])=>db.prepare(`select count(*) n from (select * from (${a} except ${b}) union all select * from (${b} except ${a}))`).get().n===0;
 const check=id=>{
  if(id==='test.lab.valid')return db.prepare('select count(*) n from raw where cents<0 or id is null').get().n===0;
  if(id==='test.lab.end_to_end')return equal([rawAll,martAll]);
  if(!queries[id])throw Error('Test outside lab allowlist');
  return equal(queries[id]);
 };
 const initial={metadata:{invocation_id:'incident'},results:['test.lab.valid','test.lab.end_to_end',
  ...(scenario==='compensating'?['test.lab.a_mart']:[])].map(id=>({unique_id:id,status:check(id)?'pass':'fail'}))};
 let run=0;
 const observe=async id=>({test:id,status:check(id)?'pass':'fail',runId:'followup-'+(++run)});
 return {manifest:structuredClone(manifest),results:initial,contract:structuredClone(contract),observe,
  check,close:()=>db.close()};
}
export async function evaluateBoundaryLab(){
 const rows=[];
 for(const scenario of cases){
  const lab=createBoundaryLab(scenario);
  try{
   const result=await investigateBoundaries(lab.manifest,lab.results,lab.contract,lab.observe,
    {maxChecks:4,costBudget:6,stopAfterFirst:true,preconditions:['test.lab.valid']});
   const fixed=ids.map(test=>({test,status:lab.check(test)?'pass':'fail'}));
   // Matched stopping rule and precondition for a fixed-order baseline.
   const known=new Map(lab.results.results.map(r=>[r.unique_id,r.status]));
   let fixedCost=0,fixedChecks=0;
   const supported=()=>ids.filter((id,i)=>known.get(id)==='fail'&&
    (i<2||known.get(ids[i-2])==='pass'));
   if(known.get('test.lab.valid')==='pass')for(const [i,id] of ids.entries()){
    if(supported().length)break;
    if(known.has(id))continue;
    known.set(id,lab.check(id)?'pass':'fail');fixedChecks++;fixedCost+=lab.contract.boundaries[i].cost;
   }
   rows.push({scenario,initial:lab.results.results.map(r=>({test:r.unique_id,status:r.status})),
    adaptive:{state:result.state,termination:result.termination,spent:result.spent,localized:result.localized,
     unobserved:result.unobserved,observations:result.observations,trace:result.trace},
    fixedStop:{checks:fixedChecks,cost:fixedCost,localized:supported()},
    fixedFullScan:{checks:fixed.length,cost:6,failed:fixed.filter(r=>r.status==='fail').map(r=>r.test)}});
  }finally{lab.close();}
 }
 return {scope:'Synthetic branching SQLite fixtures. Fixed full scan observes every boundary. Adaptive stops at the first supported discrepancy; coverage differs. Costs are declared units. No production or causal validation.',rows};
}
