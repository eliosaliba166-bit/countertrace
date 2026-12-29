import crypto from 'node:crypto';
const digest=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
export function createApproval({sql,contract,policy,engineVersion}){
 if(typeof sql!=='string'||!contract||!policy||typeof engineVersion!=='string')throw Error('SQL, contract, policy, and engine version are required');
 const conditions=(contract.assumptions??[]).map((item,index)=>{
  if(!item||typeof item!=='object'||typeof item.type!=='string')throw Error(`Invalid approval assumption ${index+1}`);
  return {id:String(item.id??`assumption-${index+1}`),type:item.type,...Object.fromEntries(Object.entries(item).filter(([key])=>!['id','type'].includes(key)))};
 });
 return {schemaVersion:2,approved:true,conditions,conditionText:conditions.map(describeCondition),hashes:{sql:digest(sql),contract:digest(contract),policy:digest(policy),domain:digest({columns:contract.columns,min:contract.min,max:contract.max}),engineVersion:digest(engineVersion)}};
}
export function checkApproval(approval,current){
 if(!approval||![1,2].includes(approval.schemaVersion)||approval.approved!==true)return {valid:false,reason:'No valid approval record'};
 let expected;try{expected=createApproval(current);}catch{return {valid:false,reason:'Current SQL, contract, policy, or engine version is missing'};}
 for(const key of ['sql','contract','policy','domain','engineVersion'])if(approval.hashes?.[key]!==expected.hashes[key])return {valid:false,reason:`Approval is stale: ${key} hash changed`};
 return {valid:true,reason:'Approval matches the exact SQL, contract, policy, domain, and engine version'};
}

function describeCondition(c){
 if(c.type==='unique')return `${c.column} is unique`;
 if(c.type==='nonnegative')return `${c.column} is at least zero`;
 if(c.type==='not-null')return `${c.column} is not NULL`;
 throw Error(`Unsupported approval condition: ${c.type}`);
}

/** Recheck new rows against the conditions attached to an approval. */
export function recheckApprovalData(approval,rows,{sql,contract,policy,engineVersion}={}){
 const freshness=checkApproval(approval,{sql,contract,policy,engineVersion});
 if(!freshness.valid)return {state:'STALE_APPROVAL',revoked:false,reason:freshness.reason};
 if(!Array.isArray(rows))throw Error('Data rows must be an array');
 for(const condition of approval.conditions??[]){
  const label=describeCondition(condition),column=condition.column;
  if(condition.type==='unique'){
   const seen=new Map();
   for(const [index,row] of rows.entries()){
    const value=row?.[column];if(seen.has(value))return {state:'APPROVAL_REVOKED',revoked:true,condition,label,counterexample:{column,value,firstRow:seen.get(value),duplicateRow:index,expectedUnique:true,actualUnique:false}};
    seen.set(value,index);
   }
  }else if(condition.type==='nonnegative'){
   const index=rows.findIndex(row=>row?.[column]!=null&&Number(row[column])<0);
   if(index>=0)return {state:'APPROVAL_REVOKED',revoked:true,condition,label,counterexample:{column,value:rows[index][column],row:index,expected:'>= 0'}};
  }else if(condition.type==='not-null'){
   const index=rows.findIndex(row=>row?.[column]==null);
   if(index>=0)return {state:'APPROVAL_REVOKED',revoked:true,condition,label,counterexample:{column,value:null,row:index,expected:'not NULL'}};
  }else describeCondition(condition);
 }
 return {state:'APPROVAL_REMAINS_VALID',revoked:false,checked:approval.conditions?.length??0,rows:rows.length};
}
