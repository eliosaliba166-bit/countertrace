// Recorded relational snapshots only. No SQL, network or repairs are executed.
export function triageRelational({orders,customers,joined}){
 if(!Array.isArray(orders)||!Array.isArray(customers)||!Array.isArray(joined)||
  orders.length>50000||customers.length>50000||joined.length>100000)
  throw Error('Expected bounded orders, customers and joined snapshots');
 const id=v=>typeof v==='string'&&v.trim().length>0&&v.length<=120;
 const parent=new Set(),source=new Map(),business=new Map(),output=new Map();
 for(const c of customers){
  if(!c||!id(c.id)||parent.has(c.id))throw Error('Invalid or duplicate customer ID');
  parent.add(c.id);
 }
 for(const o of orders){
  if(!o||!id(o.rid)||!id(o.orderId)||!(o.customerId===null||id(o.customerId))||source.has(o.rid))
   throw Error('Invalid or duplicate source record ID');
  source.set(o.rid,o);if(!business.has(o.orderId))business.set(o.orderId,[]);
  business.get(o.orderId).push(o.rid);
 }
 for(const row of joined){
  if(!row||!id(row.rid))throw Error('Invalid joined record ID');
  output.set(row.rid,(output.get(row.rid)??0)+1);
 }
 const findings=[],add=(kind,rows)=>{if(rows.length)findings.push({kind,count:rows.length,witnesses:rows.slice(0,12)});};
 add('upstream null reference',orders.filter(o=>o.customerId===null).map(o=>o.rid));
 add('upstream orphan reference',orders.filter(o=>o.customerId!==null&&!parent.has(o.customerId)).map(o=>o.rid));
 const duplicates=[...business].filter(([,ids])=>ids.length>1);
 add('duplicate business key',duplicates.map(([,ids])=>ids[0]));
 if(duplicates.length){
  findings.at(-1).details=duplicates.slice(0,12).map(([orderId,rids])=>({
   orderId,recordCount:rids.length,recordIds:rids.slice(0,12),truncated:rids.length>12
  }));
 }
 add('valid source absent after join',orders.filter(o=>o.customerId!==null&&parent.has(o.customerId)&&!output.has(o.rid)).map(o=>o.rid));
 add('unknown output record',[...output.keys()].filter(rid=>!source.has(rid)));
 add('duplicate output record',[...output].filter(([,n])=>n>1).map(([rid])=>rid));
 add('invalid source included after join',[...output.keys()].filter(rid=>{
  const o=source.get(rid);return o&&(o.customerId===null||!parent.has(o.customerId));
 }));
 const upstream=findings.filter(f=>['upstream null reference','upstream orphan reference','duplicate business key'].includes(f.kind));
 const ambiguous=findings.length>1||findings.some(f=>['unknown output record','duplicate output record','invalid source included after join'].includes(f.kind));
 return {state:findings.length?'review':'no observed violation',suggestedLead:findings.length===1&&!ambiguous?findings[0].kind:null,
  firstStage:upstream.length?'source':findings.length?'join':null,ambiguous,findings,
  scope:'Declared order-key uniqueness and required customer references, with one output per valid source row. Findings describe observed violations, not proven root causes.'};
}
