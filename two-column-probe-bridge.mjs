import {readFileSync} from 'node:fs';
import {investigateTwoColumnChallenged} from './two-column-investigator.mjs';
const rows=JSON.parse(readFileSync(0,'utf8'));
const result=rows.map(({values})=>{
 const lookup=new Map(values.map(([a,d,y])=>[a+','+d,y]));
 const run=investigateTwoColumnChallenged((a,d)=>{
  if(!lookup.has(a+','+d))throw Error('Missing materialized output');
  return lookup.get(a+','+d);
 },{budget:8});
 return {state:run.state,candidate:run.compatible[0]??null,observations:run.observations};
});
process.stdout.write(JSON.stringify(result));
