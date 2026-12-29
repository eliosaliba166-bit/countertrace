import {createHash} from 'node:crypto';
const sentinel='_dbt_utils_surrogate_key_null_';
// Model the current dbt-utils default string concatenation before hashing.
// Only string/null inputs are supported. Adapter casts and dispatch can differ.
export function auditSurrogateKeys(rows,{nullAsEmpty=false}={}){
 if(!Array.isArray(rows)||rows.length>10000||typeof nullAsEmpty!=='boolean')throw Error('Invalid key rows');
 const width=rows[0]?.length??0;
 if(rows.length&&(!Number.isInteger(width)||width<1||width>16))throw Error('Expected 1 to 16 key fields');
 const groups=new Map(),tuples=new Map();
 for(const [i,row] of rows.entries()){
  if(!Array.isArray(row)||row.length!==width||Array.from(row).some(v=>v!==null&&
   (typeof v!=='string'||v.length>256||!v.isWellFormed())))throw Error('Invalid key at row '+(i+1));
  const tuple=JSON.stringify(row),preimage=row.map(v=>v===null?(nullAsEmpty?'':sentinel):v).join('-');
  if(!tuples.has(tuple))tuples.set(tuple,[]);
  tuples.get(tuple).push(i+1);
  if(!groups.has(preimage))groups.set(preimage,new Map());
  const group=groups.get(preimage);
  if(!group.has(tuple))group.set(tuple,[]);
  group.get(tuple).push(i+1);
 }
 const collisions=[...groups].filter(([,g])=>g.size>1);
 const duplicates=[...tuples].filter(([,indices])=>indices.length>1);
 return {scope:'String/null preimage model of the current dbt-utils default. Adapter casts, dispatch and actual database behavior require verification.',
  rows:rows.length,width,nullAsEmpty,distinctTuples:tuples.size,distinctPreimages:groups.size,
  collisionGroups:collisions.length,duplicateTupleGroups:duplicates.length,
  collisions:collisions.slice(0,20).map(([preimage,g])=>({
   preimageSha256:createHash('sha256').update(preimage).digest('hex'),
   witnesses:[...g].slice(0,8).map(([tuple,indices])=>({tuple:JSON.parse(tuple),rows:indices.slice(0,8)})),
   distinctTuples:g.size})),
  duplicates:duplicates.slice(0,20).map(([tuple,indices])=>({tuple:JSON.parse(tuple),rows:indices.slice(0,8)})),
  note:'Equal preimages collide under any deterministic hash. Distinct preimages can still have hash collisions. Review actual compiled SQL and business key semantics.'};
}
