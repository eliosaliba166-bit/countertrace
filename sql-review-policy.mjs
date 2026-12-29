import {residualFeatures} from './fault-model.mjs';

// The model never authorizes changes. A narrowly defined fallback permits
// human review when the model cannot distinguish inputs, but only for an
// exact restoration of the trusted SQL. The caller must still replay it.
export function assessSqlReviewPolicy({model,selection,approvedSql,contract,trainingRows}){
 if(selection?.state!=='review')return {allowed:false,reason:'SQL checks did not pass'};
 if(model?.state==='advisory'&&model.label==='scale')
  return {allowed:true,reason:'Scale advisory and SQL checks accepted'};
 if(model?.state==='abstain'&&model.label===null&&selection.sql===approvedSql&&
  typeof approvedSql==='string'&&contract&&Number.isFinite(contract.a)&&Number.isFinite(contract.b)&&
  Array.isArray(trainingRows)&&trainingRows.length>=4&&
  trainingRows.every(r=>r&&Number.isFinite(r.x)&&Number.isFinite(r.observed))&&
  residualFeatures(contract,trainingRows)===null)
  return {allowed:true,reason:'Model lacks distinguishable residuals; exact trusted SQL restoration requires review'};
 return {allowed:false,reason:'Model could not support a bounded affine candidate'};
}
