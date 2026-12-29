import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mutationCases} from './browser-mutation-corpus.mjs';
import {runAudit} from './browser/engine.mjs';
import {parseExpression,compileExpression} from './browser/expression.mjs';
import {randomProbes} from './browser/branch-planner.mjs';
const read=n=>readFileSync(new URL(n,import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const cases=mutationCases(),sources=['evaluate-browser-mutations.mjs','browser-mutation-corpus.mjs',
 'browser/engine.mjs','browser/expression.mjs','browser/branch-planner.mjs','browser/planner-v2.mjs',
 'browser/BROWSER-ASSETS.json'];
const plan={scope:'Authored guard mutations. Not independent or production incidents.',
 sources:Object.fromEntries(sources.map(n=>[n,sha(read(n))])),casesSha256:sha(JSON.stringify(cases)),
 budget:8,randomTrials:32};
const freeze=new URL('BROWSER-MUTATION-FREEZE.json',import.meta.url);
if(process.argv.includes('--freeze')){
 writeFileSync(freeze,JSON.stringify(plan,null,2)+'\n',{flag:'wx'});process.exit(0);
}
if(!process.argv.includes('--run')&&!process.argv.includes('--verify'))throw Error('Use --freeze, --run or --verify');
if(JSON.stringify(JSON.parse(readFileSync(freeze)))!==JSON.stringify(plan))throw Error('Frozen inputs changed');
const require=createRequire(import.meta.url),init=require('./browser/vendor/sqljs/sql-wasm.js');
const SQL=await init({wasmBinary:read('browser/vendor/sqljs/sql-wasm.wasm')});
const contract=(a,d)=>Math.floor(a*(10000-d)/10000);
function interval(k,n){
 if(!n)return null;const z=1.95996398454,p=k/n,den=1+z*z/n;
 const center=(p+z*z/(2*n))/den,margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;
 return [Math.max(0,center-margin),Math.min(1,center+margin)].map(x=>+x.toFixed(4));
}
const rows=[];
for(const [index,c] of cases.entries()){
 const result=runAudit(SQL,c.sql,8);
 const db=new SQL.Database();
 try{
  const sql=compileExpression(parseExpression(c.sql));
  const stmt=db.prepare('select ('+sql+') as y from (select ? as a, ? as d)');
  function readValue(a,d){stmt.bind([a,d]);stmt.step();const y=stmt.get()[0];stmt.reset();return y;}
  if(c.fault&&readValue(...c.witness)===contract(...c.witness))throw Error('Invalid label '+c.id);
  let randomHits=0;
  for(let t=0;t<32;t++){
   const seed=(0x714acb1+Math.imul(index+1,104729)+Math.imul(t+1,2654435761))>>>0;
   if(randomProbes(8,seed).some(([a,d])=>readValue(a,d)!==contract(a,d)))randomHits++;
  }
  stmt.free();
  const summarize=r=>({detected:r.state==='violation',calls:r.observations.length,witness:r.witness});
  rows.push({id:c.id,family:c.family,fault:c.fault,planned:summarize(result.planned),
   literal:summarize(result.literal),boundary:summarize(result.boundary),
   random:summarize(result.random),randomHits});
 }finally{db.close();}
}
const summary=[...new Set(rows.map(r=>r.family)),'all-faults'].map(family=>{
 const g=rows.filter(r=>family==='all-faults'?r.fault:r.family===family),n=g.length;
 const metric=k=>{const detected=g.filter(r=>r[k].detected).length;
  return {detected,total:n,wilson95:interval(detected,n),calls:g.reduce((s,r)=>s+r[k].calls,0)};};
 return {family,planned:metric('planned'),literal:metric('literal'),boundary:metric('boundary'),
  random:metric('random'),randomTrials:{hits:g.reduce((s,r)=>s+r.randomHits,0),total:n*32}};
});
const report={scope:plan.scope,freezeSha256:sha(readFileSync(freeze)),
 limitations:'Wilson intervals are descriptive. Authored cases share templates and are not independent. Random trials reuse cases.',
 summary,rows};
const output=new URL('BROWSER-MUTATION-STUDY.json',import.meta.url),data=JSON.stringify(report,null,2)+'\n';
if(process.argv.includes('--run'))writeFileSync(output,data,{flag:'wx'});
else if(readFileSync(output,'utf8')!==data)throw Error('Study replay differs');
console.log(JSON.stringify(summary));
