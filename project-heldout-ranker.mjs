import {readFileSync} from 'node:fs';
import {adaptObservation} from './evaluate-datatrace.mjs';
import {rankDbtSources} from './dbt-source-review.mjs';
import {candidateFeatures,featureNames} from './dbt-learned-rank.mjs';
import {issueLeads} from './dbt-issue-ranker.mjs';

export const features=[...featureNames,'isSource','nameOverlap','issueOverlap','issueCount'];
const words=s=>new Set(String(s).toLowerCase().split(/[^a-z0-9]+/).filter(x=>x.length>2));
// Inference receives only project artifacts and observations, never task IDs or labels.
export function candidateRows(project,observations){
 const a=adaptObservation(project,observations);
 if(!a||!observations.length)return [];
 const base=rankDbtSources(a.manifest,a.results).ranked;
 const issues=issueLeads(project.issues??[],observations,base);
 const byNode=new Map(issues.map(c=>[c.node,c]));
 const query=words(observations.map(o=>o.name??'').join(' '));
 return base.map(c=>{
  const leads=byNode.get(c.node)?.leads??[],name=words(c.node.split('.').at(-1).replaceAll('_',' '));
  const overlap=[...name].filter(w=>query.has(w)).length/Math.max(1,name.size);
  return {node:c.node,x:[...candidateFeatures(c),Number(c.node.startsWith('source.')),overlap,
   Math.max(0,...leads.map(l=>l.weight)),Math.min(1,leads.length/3)]};
 });
}
export function targetNode(gold){
 const [kind,name]=String(gold).split(':');
 return kind==='model'?'model.dt.'+name:kind==='table'?'source.dt.'+name:null;
}
const sigmoidNegative=x=>x>=0?Math.exp(-x)/(1+Math.exp(-x)):1/(1+Math.exp(x));
// Pairwise logistic ranking, equal total weight per training task.
export function trainRanker(tasks,{iterations=200,rate=.1,penalty=.05}={}){
 const pairs=[];
 for(const task of tasks){
  const positive=task.candidates.find(c=>c.node===task.target);
  if(!positive)continue;
  const negatives=task.candidates.filter(c=>c.node!==task.target);
  for(const n of negatives)pairs.push({delta:positive.x.map((v,i)=>v-n.x[i]),weight:1/negatives.length});
 }
 const weights=Array(features.length).fill(0),taskWeight=pairs.reduce((s,p)=>s+p.weight,0);
 if(!taskWeight)return weights;
 for(let step=0;step<iterations;step++){
  const grad=weights.map(w=>penalty*w);
  for(const p of pairs){
   const margin=p.delta.reduce((s,v,i)=>s+v*weights[i],0);
   const factor=p.weight*sigmoidNegative(margin)/taskWeight;
   for(let i=0;i<grad.length;i++)grad[i]-=factor*p.delta[i];
  }
  for(let i=0;i<weights.length;i++)weights[i]-=rate*grad[i];
 }
 return weights;
}
export function orderCandidates(rows,weights){
 if(weights.length!==features.length||weights.some(w=>!Number.isFinite(w)))throw Error('Invalid weights');
 return rows.map(c=>({...c,score:c.x.reduce((s,v,i)=>s+v*weights[i],0)}))
  .sort((a,b)=>b.score-a.score||a.node.localeCompare(b.node));
}
export function loadPublicTasks(){
 const f=JSON.parse(readFileSync(new URL('./DATATRACE-STATIC-FIXTURE.json',import.meta.url),'utf8'));
 return f.tasks.map(t=>({project:t.project,id:t.id,target:targetNode(t.goldNode),
  candidates:candidateRows(f.projects[t.project],t.observed)}));
}
export function evaluateProjectHoldout(tasks=loadPublicTasks()){
 const projects=[...new Set(tasks.map(t=>t.project))].sort(),rows=[],folds=[];
 for(const project of projects){
  const train=tasks.filter(t=>t.project!==project),test=tasks.filter(t=>t.project===project);
  const weights=trainRanker(train);
  folds.push({heldOut:project,trainingProjects:projects.filter(p=>p!==project),trainingTasks:train.length,weights});
  for(const t of test){
   const ranking=orderCandidates(t.candidates,weights).map(c=>c.node);
   const baseline=t.candidates.map(c=>c.node);
   rows.push({id:t.id,project,target:t.target,ranking,baseline,
    rank:ranking.indexOf(t.target)+1,baselineRank:baseline.indexOf(t.target)+1});
  }
 }
 const metric=key=>({top1:rows.filter(r=>r[key]===1).length,top3:rows.filter(r=>r[key]>0&&r[key]<=3).length,
  covered:rows.filter(r=>r[key]>0).length});
 const byProject=Object.fromEntries(projects.map(p=>{
  const subset=rows.filter(r=>r.project===p);
  const count=key=>({top1:subset.filter(r=>r[key]===1).length,top3:subset.filter(r=>r[key]>0&&r[key]<=3).length,
   covered:subset.filter(r=>r[key]>0).length});
  return [p,{total:subset.length,heldOut:count('rank'),existingSourceRanker:count('baselineRank')}];
 }));
 return {scope:'Leave-one-project-out on 15 previously inspected public tasks. Labels enter training only for other projects. This is exploratory and not official DataTrace grading.',
  features,hyperparameters:{iterations:200,rate:.1,penalty:.05},metrics:{total:rows.length,
   heldOut:metric('rank'),existingSourceRanker:metric('baselineRank')},byProject,folds,rows};
}
