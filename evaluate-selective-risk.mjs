import {withJaffleScenario} from './jaffle-active-sql.mjs';
import {jaffleCases,declaredJaffleHypotheses,runDeclaredJaffleStep} from './jaffle-declared-workflow.mjs';
import {predictDeclared} from './declared-probe-planner.mjs';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function wilson(k,n){
 if(!Number.isInteger(k)||!Number.isInteger(n)||k<0||n<k)throw Error('Invalid count');
 if(!n)return null;
 const z=1.96,p=k/n,d=1+z*z/n,c=(p+z*z/(2*n))/d,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
 return [Math.max(0,c-h),Math.min(1,c+h)];
}
export function evaluateSelectiveRisk(){
 const rows=[];
 for(const id of jaffleCases){
  const policies={sample:runDeclaredJaffleStep(id,6),challenge:runDeclaredJaffleStep(id,6,true),
   audit:runDeclaredJaffleStep(id,6,false,true)};
  withJaffleScenario(id,observe=>{
   for(const [policy,result] of Object.entries(policies)){
    const h=declaredJaffleHypotheses.find(x=>x.id===result.candidate);
    let witness=null;
    if(h)for(let lo=0;lo<=3000&&!witness;lo+=128){
     const values=observe.batch(lo,Math.min(3000,lo+127));
     for(const [i,actual] of values.entries()){
      const input=lo+i,expected=predictDeclared(h,input);
      if(actual!==expected){witness={input,actual,expected};break;}
     }
    }
    rows.push({id,policy,accepted:!!h,wrong:!!h&&!!witness,witness});
   }
  });
 }
 const metrics=Object.fromEntries(['sample','challenge','audit'].map(policy=>{
  const group=rows.filter(r=>r.policy===policy),accepted=group.filter(r=>r.accepted).length,wrong=group.filter(r=>r.wrong).length;
  return [policy,{cases:group.length,accepted,wrong,coverage:accepted/group.length,
   selectiveRisk:accepted?wrong/accepted:null,wilson95:wilson(wrong,accepted)}];
 }));
 const sources=Object.fromEntries(['evaluate-selective-risk.mjs','jaffle-active-sql.mjs','jaffle-declared-workflow.mjs',
  'declared-probe-planner.mjs'].map(n=>[n,createHash('sha256').update(readFileSync(new URL(n,import.meta.url))).digest('hex')]));
 return {scope:'Selective risk on thirteen authored SQLite scenarios. Wrong means a returned candidate differs on at least one integer in 0–3000. Wilson intervals are descriptive and do not establish production calibration. Audit evaluates the same bounded domain used as truth.',sources,metrics,rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const report=evaluateSelectiveRisk(),url=new URL('SELECTIVE-RISK-EVIDENCE.json',import.meta.url);
 if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
 if(process.argv.includes('--verify')&&readFileSync(url,'utf8')!==JSON.stringify(report,null,2)+'\n')throw Error('Risk receipt differs');
 console.log(JSON.stringify(report.metrics));
}
