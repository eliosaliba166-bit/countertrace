import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {makePairPool} from './two-column-investigator.mjs';
import {featureNames,probeFeatures} from './learned-probe-policy.mjs';
import {generatedCases,netContract} from './generated-probe-corpus.mjs';
import {withGeneratedSql,shuffled} from './generated-probe-sql.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const names=['train-probe-policy.mjs','evaluate-learned-probes.mjs','learned-probe-policy.mjs',
 'generated-probe-corpus.mjs','generated-probe-sql.mjs','two-column-investigator.mjs','auditable-probe-agent.mjs'];
const sources=Object.fromEntries(names.map(n=>[n,sha(readFileSync(new URL(n,import.meta.url)))]));
const pool=makePairPool(),cases=generatedCases('train'),examples=[];
withGeneratedSql(prepare=>{
 for(const [index,c] of cases.entries()){
  const read=prepare(c.sql),[wa,wd]=c.witness;
  if(read(wa,wd)===netContract(wa,wd))throw Error('Invalid witness '+c.id);
  const values=pool.map(([a,d])=>({amount:a,discount:d,output:read(a,d)}));
  const clean=shuffled(values.map(o=>[o.amount,o.discount]),1000+index)
   .filter(([a,d])=>read(a,d)===netContract(a,d));
  for(const count of [0,1,2,4]){
   const observations=clean.slice(0,count).map(([amount,discount])=>({amount,discount,output:read(amount,discount)}));
   const used=new Set(observations.map(o=>o.amount+','+o.discount));
   for(const o of values){
    if(used.has(o.amount+','+o.discount))continue;
    examples.push([probeFeatures([o.amount,o.discount],observations,pool.length),
     Number(o.output!==netContract(o.amount,o.discount))]);
   }
  }
 }
});
const weights=featureNames.map(()=>0),epochs=120,rate=.3,regularization=.001;
for(let epoch=0;epoch<epochs;epoch++){
 const gradient=weights.map(()=>0);
 for(const [x,y] of examples){
  const z=x.reduce((s,v,i)=>s+v*weights[i],0),p=1/(1+Math.exp(-z));
  for(let i=0;i<weights.length;i++)gradient[i]+=(p-y)*x[i];
 }
 for(let i=0;i<weights.length;i++)weights[i]-=rate*(gradient[i]/examples.length+(i?regularization*weights[i]:0));
}
const model={method:'L2 logistic regression, full-batch gradient descent',features:featureNames,weights,
 training:{cases:cases.length,examples:examples.length,epochs,rate,regularization,
  families:[...new Set(cases.map(c=>c.family))].sort()},sources};
const url=new URL('LEARNED-PROBE-MODEL.json',import.meta.url),data=JSON.stringify(model,null,2)+'\n';
if(process.argv.includes('--write'))writeFileSync(url,data,{flag:'wx'});
else if(process.argv.includes('--verify')){
 if(readFileSync(url,'utf8')!==data)throw Error('Training reproduction differs');
}else throw Error('Pass --write or --verify');
console.log(JSON.stringify(model.training));
