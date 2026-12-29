import {auditCohorts} from './cohort-audit.mjs';
import {DatabaseSync} from 'node:sqlite';
const names=[
 ['North','South','East','West'],['Harbor','Forest','Hill','River'],['Lake','Park','Ridge','Vale']
];
const patterns=[[],[1],[0,1],[0,1,3]];
function task(pair,variant){
 const groups=names[variant],bad=patterns[pair],scale=[2,3,4][variant],offset=[3,1,2][variant];
 const records=[];
 for(let i=0;i<6;i++)for(let g=0;g<4;g++){
  const input=i+1+variant*2,affected=bad.includes(g)&&(pair===2?i%2===0:(i+g)%3===0);
  const shift=affected?(g%2?-2:2)*(pair+1):0;
  records.push({group:groups[g],input,output:scale*input+offset+shift});
 }
 return {id:'task-'+pair+'-'+variant,contract:{scale,offset},records,
  answer:{groups:bad.map(i=>groups[i]).sort(),decision:bad.length?'review':'complete'}};
}
// A real grouped SQL baseline. It exposes the same core failure counts and
// first witness positions as the Countertrace view.
export function studySqlReport(records,{scale,offset}){
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('create table r (idx integer primary key, grp text, x real, y real)');
  const insert=db.prepare('insert into r values (?, ?, ?, ?)');
  for(const [i,r] of records.entries())insert.run(i+1,r.group,r.input,r.output);
  return db.prepare(`select grp as "group", count(*) as count,
   sum(case when y != ?*x+? then 1 else 0 end) as violations,
   min(case when y != ?*x+? then idx end) as firstRow,
   max(abs(y-(?*x+?))) as maxError
   from r group by grp order by violations desc, maxError desc, grp`).all(scale,offset,scale,offset,scale,offset)
   .map(r=>({group:r.group,count:r.count,violations:r.violations,firstRow:r.firstRow}));
 }finally{db.close();}
}
export function studyPlan(order=0){
 if(![0,1,2].includes(order))throw Error('Invalid study order');
 const plan=[];
 for(const variant of [0,1,2])for(let pair=0;pair<4;pair++){
  const condition=['raw','sql','countertrace'][(pair+variant+order)%3];
  const item=task(pair,variant);
  plan.push({id:item.id,condition,contract:item.contract,
   records:condition==='raw'?item.records:null,
   audit:condition==='countertrace'?auditCohorts(item.records,item.contract):null,
   sql:condition==='sql'?studySqlReport(item.records,item.contract):null});
 }
 // The same shuffled task positions are used for all three orders, retaining
 // the rotation of conditions for each task across orders.
 let seed=73129;
 for(let i=plan.length-1;i>0;i--){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  const j=Math.floor(seed/4294967296*(i+1));[plan[i],plan[j]]=[plan[j],plan[i]];
 }
 return plan;
}
export function scoreStudyAnswer({id,groups,decision}){
 if(typeof id!=='string'||!Array.isArray(groups)||groups.length>4||
  groups.some(g=>typeof g!=='string'||g.length>100)||!['review','complete'].includes(decision))
  throw Error('Invalid study answer');
 const match=/^task-([0-3])-([012])$/.exec(id);if(!match)throw Error('Unknown study task');
 const answer=task(Number(match[1]),Number(match[2])).answer;
 const actual=[...new Set(groups.map(g=>g.trim()))].sort();
 return {correct:decision===answer.decision&&JSON.stringify(actual)===JSON.stringify(answer.groups)};
}

export function scoreStudySession({order,answers}){
 if(![0,1,2].includes(order)||!Array.isArray(answers)||answers.length!==12)
  throw Error('Invalid study session');
 const plan=studyPlan(order);
 return answers.map((answer,i)=>{
  if(!answer||answer.id!==plan[i].id||answer.condition!==plan[i].condition)
   throw Error('Study answers do not match the assigned order');
  return scoreStudyAnswer(answer);
 });
}
