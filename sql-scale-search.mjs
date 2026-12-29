import {recordedClose} from './core.mjs';

// Trusted local SQL only. Search a bounded family of divisor substitutions
// in one known stage. Candidate selection sees training rows only.
export function selectSqlScaleCandidate(db,brokenSql,expectedCents,{approvedSql}={}){
 const pattern=/\bamount\s*\/\s*(\d+)\b/g,matches=[...brokenSql.matchAll(pattern)];
 if(matches.length!==1||!(expectedCents instanceof Map))throw Error('Unsupported SQL scale expression');
 if(typeof approvedSql!=='string'||[...approvedSql.matchAll(pattern)].length!==1)
  throw Error('A trusted SQL template is required');
 const current=Number(matches[0][1]);
 if(!Number.isSafeInteger(current)||current<1||current>1000000)throw Error('Unsupported divisor');
 // Exact text comparison is intentionally conservative. Only the divisor
 // may differ from the pinned template, including in nested expressions.
 const shape=sql=>sql.replace(pattern,'amount / __DIVISOR__');
 if(shape(brokenSql)!==shape(approvedSql))return {state:'abstain',
  reason:'SQL differs from the approved template outside the divisor',candidates:[]};
 const candidates=[];
 const trainCount=[...expectedCents.keys()].filter(id=>id%3!==0).length;
 const holdoutCount=expectedCents.size-trainCount;
 for(const divisor of [1,10,100,1000]){
  if(divisor===current)continue;
  const sql=brokenSql.replace(pattern,'amount / '+divisor);
  const rows=db.prepare('select payment_id,amount from ('+sql+') where payment_id % 3 != 0').all();
  const valid=rows.length>0&&rows.length===trainCount&&new Set(rows.map(r=>r.payment_id)).size===rows.length&&
   rows.every(r=>r.payment_id%3!==0&&expectedCents.has(r.payment_id));
  const matching=valid?rows.filter(r=>recordedClose(r.amount,expectedCents.get(r.payment_id)/100)).length:0;
  candidates.push({divisor,sql,trainingRows:rows.length,matching,valid});
 }
 const eligible=candidates.filter(c=>c.valid&&c.matching===c.trainingRows);
 if(eligible.length!==1)return {state:'abstain',reason:'No unique candidate matches training rows',
  candidates:candidates.map(({sql,...summary})=>summary)};
 const winner=eligible[0];
 const held=db.prepare('select payment_id,amount from ('+winner.sql+') where payment_id % 3 = 0').all();
 const holdoutMatches=held.filter(r=>expectedCents.has(r.payment_id)&&
  recordedClose(r.amount,expectedCents.get(r.payment_id)/100)).length;
 const summary=candidates.map(({sql,...rest})=>rest);
 if(!held.length||held.length!==holdoutCount||new Set(held.map(r=>r.payment_id)).size!==held.length||
  holdoutMatches!==held.length)return {state:'abstain',reason:'Candidate failed holdout checks',
  candidates:summary,holdoutRows:held.length,holdoutMatches};
 return {state:'review',sql:winner.sql,divisor:winner.divisor,current,candidates:summary,
  trainingRows:winner.trainingRows,holdoutRows:held.length,holdoutMatches};
}
