import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';

const digest=value=>crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
export function reverifyIncrementally({models,evaluate,cache={schemaVersion:1,entries:{}}}){
 if(!Array.isArray(models)||models.length>10000||typeof evaluate!=='function')throw Error('Invalid incremental re-verification input');
 if(!cache||cache.schemaVersion!==1||!cache.entries||typeof cache.entries!=='object'||Array.isArray(cache.entries))throw Error('Invalid incremental cache');
 const byId=new Map();for(const model of models){if(!model||typeof model.id!=='string'||!model.id||byId.has(model.id)||typeof model.sql!=='string'||typeof model.expectedSql!=='string'||!model.fixtures||typeof model.fixtures!=='object')throw Error('Each model needs a unique id, SQL, reference SQL, and fixtures');byId.set(model.id,model);}
 for(const model of models)for(const dependency of model.dependsOn??[])if(!byId.has(dependency))throw Error(`Unknown dependency ${dependency} in ${model.id}`);
 const state=new Map(),active=new Set();function visit(id){if(state.get(id)===2)return;if(active.has(id))throw Error(`Dependency cycle includes ${id}`);active.add(id);for(const dep of byId.get(id).dependsOn??[])visit(dep);active.delete(id);state.set(id,2);}for(const id of byId.keys())visit(id);
 const keyOf=model=>digest({sql:model.sql,expectedSql:model.expectedSql,fixtures:model.fixtures,dependsOn:model.dependsOn??[],engine:model.engine??'node:sqlite'});
 const changed=new Set(models.filter(model=>cache.entries[model.id]?.key!==keyOf(model)).map(model=>model.id));
 let expanded=true;while(expanded){expanded=false;for(const model of models)if(!changed.has(model.id)&&(model.dependsOn??[]).some(id=>changed.has(id))){changed.add(model.id);expanded=true;}}
 const next={schemaVersion:1,entries:{}},results=[],timings={evaluateMs:0};let reused=0,checked=0;
 for(const model of models){const key=keyOf(model),prior=cache.entries[model.id];if(!changed.has(model.id)&&prior?.key===key){next.entries[model.id]=prior;results.push({id:model.id,...prior.result,reused:true});reused++;continue;}
  const start=performance.now(),result=evaluate(model);timings.evaluateMs+=performance.now()-start;const entry={key,result};next.entries[model.id]=entry;results.push({id:model.id,...result,reused:false});checked++;
 }
 return {state:results.some(x=>x.verdict==='COUNTEREXAMPLE_FOUND')?'COUNTEREXAMPLE_FOUND':results.some(x=>x.verdict==='ABSTAINED')?'ABSTAINED':'VERIFIED_WITHIN_BOUNDS',total:models.length,checked,reused,invalidated:[...changed],results,cache:next,timings:{evaluateMs:Number(timings.evaluateMs.toFixed(3))},scope:'Reuses only results with identical SQL, reference, fixture, dependency list and engine key. Changed models and their dependency descendants are re-verified.'};
}
