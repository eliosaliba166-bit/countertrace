import {DatabaseSync} from 'node:sqlite';
import {investigateTwoColumnChallenged} from './two-column-investigator.mjs';

// Fixed local scenarios only. No request supplies SQL.
export const sqlCases=[
 ['clean','a*(10000-d)/10000',null],
 ['gross','a',[100,100]],
 ['discount-only','a*d/10000',[100,100]],
 ['round','(a*(10000-d)+5000)/10000',[1,1]],
 ['reverse','a*(10000+d)/10000',[100,100]],
 ['cap','a*(10000-min(d,2000))/10000',[10000,5000]],
 ['threshold','a*(10000-case when a>=5000 then d else 0 end)/10000',[4999,100]],
 ['percent','a*(100-d)/100',[100,100]],
 ['offset','a*(10000-d)/10000+1',[0,0]],
 ['floor-discount','a-(a*d/10000)',[1,1]],
 ['exclusive-threshold','a*(10000-case when a>5000 then d else 0 end)/10000',[5000,100]],
 ['minimum-charge','max(100,a*(10000-d)/10000)',[0,0]],
 ['half-discount','a*(10000-d/2)/10000',[10000,100]],
 ['cap-2500','a*(10000-min(d,2500))/10000',[10000,3000]],
 ['only-large','case when a>=9000 and d>=9000 then a else a*(10000-d)/10000 end',[9000,9000]],
 ['rare-pair','case when a=7777 and d=8888 then 0 else a*(10000-d)/10000 end',[7777,8888]],
 ['discount-basis','a*(10000-d%1000)/10000',[10000,1000]],
 ['zero','0',[100,0]],
];
export function runTwoColumnScenario(id='only-large',budget=8){
 const entry=sqlCases.find(c=>c[0]===id);
 if(!entry||![4,8,16].includes(budget))throw Error('Invalid scenario');
 const db=new DatabaseSync(':memory:');
 try{
  const prepare=expr=>db.prepare('with input(a,d) as (select cast(?1 as integer),cast(?2 as integer)) select '+expr+' as y from input');
  const actual=prepare(entry[1]),reference=prepare('a*(10000-d)/10000');
  const read=(statement,a,d)=>statement.get(a,d).y;
  const run=investigateTwoColumnChallenged((a,d)=>read(actual,a,d),{budget});
  const violations=run.observations.flatMap(o=>{
   const expected=read(reference,o.amount,o.discount);
   return o.output===expected?[]:[{...o,expected}];
  });
  return {scenario:id,budget,state:run.state,candidate:run.compatible[0]??null,
   observations:run.observations,violations,scope:'Sampled integer cents and basis points. A candidate is provisional.'};
 }finally{db.close();}
}
