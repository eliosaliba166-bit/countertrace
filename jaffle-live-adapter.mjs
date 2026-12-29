import {openJaffleTool} from './jaffle-tool.mjs';
// Trusted local example. Downstream faults are deliberately simulated.
export async function createObserver(){
 const sql=await openJaffleTool('jaffle upstream');
 return {observe(stage,x){
  if(stage==='Upstream staging SQL')return sql.observe(x)+.5;
  if(stage==='Local adjustment')return x-.5;
  if(stage==='Local export')return x;
  throw Error('Unknown stage');
 },close(){sql.close();}};
}
