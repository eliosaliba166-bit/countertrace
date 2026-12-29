import {contextDbt} from './dbt-context.mjs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
import {learnedDbtProbe} from './dbt-learned-probe.mjs';
import {robustDbtProbe} from './dbt-robust-probe.mjs';
import {guardEvidence} from './dbt-open-set-guard.mjs';
export function dbtAiReview(manifest,results){
 const baseline=contextDbt(manifest,results,{usePassEvidence:true,maxDepth:4});
 if(baseline.state==='abstain'||baseline.contextTruncated||!baseline.context.length)
  return {state:'abstain',reason:'Insufficient bounded context',issues:baseline.issues??[]};
 const learned=rankDbtLearned(manifest,results);
 const rows=baseline.context.map(c=>({node:c.node,heuristicScore:c.score,
  learnedScore:learned.ranked.find(r=>r.node===c.node)?.score??null,
  failures:c.evidence,passes:c.passingTests}));
 const lp=learnedDbtProbe(manifest,results),rp=robustDbtProbe(manifest,results);
 return {state:'advisory',sameTop:baseline.context[0]?.node===learned.ranked[0]?.node,
  heuristicOrder:baseline.context.map(c=>c.node),learnedOrder:learned.ranked.map(c=>c.node),
  candidates:rows,learnedProbe:lp.recommendation?.test??null,robustProbe:rp.recommendation?.test??null,
  guard:guardEvidence(manifest,results),
  scope:'Synthetic-trained model. Scores order investigations and are not causal probabilities. No test is executed.'};
}
