// Permit small SQL floating-point sum noise, with an absolute ceiling well
// below one cent. At large magnitudes, prefer conservative review.
function matchesCents(actual,cents){
 if(cents===null)return actual===null;
 if(typeof actual!=='number'||!Number.isFinite(actual))return false;
 const expected=cents/100;
 return actual===expected || (Math.round(actual*100)===cents &&
  Math.abs(actual-expected)<=Math.min(1e-5,1e-8+2*Number.EPSILON*Math.abs(expected)));
}
export const paymentMethods=['credit_card','coupon','bank_transfer','gift_card'];
const idOk=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120;
function add(a,b){const n=a+b;if(!Number.isSafeInteger(n))throw Error('Cent total exceeds safe integer range');return n;}

// Read-only many-to-one audit. Input cents are integers and output values are
// dollars. A left join with no payments is represented by nulls.
export function auditOrderAggregates({orders,payments,outputs}){
 if(!Array.isArray(orders)||!orders.length||orders.length>50000||!Array.isArray(payments)||payments.length>200000||
  !Array.isArray(outputs)||outputs.length>50000)throw Error('Invalid aggregate inputs or size');
 const groups=new Map(),paymentIds=new Set();
 for(const id of orders){if(!idOk(id)||groups.has(id))throw Error('Invalid or duplicate order ID');
  groups.set(id,{count:0,total:0,methods:Object.fromEntries(paymentMethods.map(m=>[m,0]))});}
 let orphanPayments=0,unknownMethods=0,inputWitnessCount=0;const inputWitnesses=[];
 const inputNote=w=>{inputWitnessCount++;if(inputWitnesses.length<12)inputWitnesses.push(w);};
 for(const p of payments){
  if(!p||!idOk(p.id)||paymentIds.has(p.id)||!idOk(p.orderId)||!idOk(p.method)||!Number.isSafeInteger(p.cents))
   throw Error('Invalid or duplicate payment');
  paymentIds.add(p.id);const group=groups.get(p.orderId),known=paymentMethods.includes(p.method);
  if(!known){unknownMethods++;inputNote({kind:'unknown method',paymentId:p.id,orderId:p.orderId,method:p.method});}
  if(!group){orphanPayments++;inputNote({kind:'orphan payment',paymentId:p.id,orderId:p.orderId});continue;}
  group.count++;group.total=add(group.total,p.cents);
  if(known)group.methods[p.method]=add(group.methods[p.method],p.cents);
 }
 const observed=new Map();
 for(const row of outputs){
  if(!row||!idOk(row.id)||observed.has(row.id)||!row.methods||
   ![row.total,...paymentMethods.map(m=>row.methods[m])].every(v=>v===null||(Number.isFinite(v)&&Math.abs(v)<=1e12)))
   throw Error('Invalid or duplicate aggregate output');
  observed.set(row.id,row);
 }
 let missingOrders=0,unexpectedOrders=0,totalViolations=0,methodViolations=0,affectedOrders=0;
 let expectedCents=0,observedDollars=0,observedCents=0,centComparable=true,witnessCount=0;const witnesses=[];
 const note=w=>{witnessCount++;if(witnesses.length<12)witnesses.push(w);};
 for(const [id,g] of groups){
  if(Math.abs(g.total)>1e14||Object.values(g.methods).some(v=>Math.abs(v)>1e14))
   throw Error('Order amount exceeds supported dollar range');
  expectedCents=add(expectedCents,g.total);
  const row=observed.get(id);if(!row){missingOrders++;note({id,kind:'missing order'});continue;}
  if(typeof row.total==='number'){
   observedDollars+=row.total;
   const cents=Math.round(row.total*100),next=observedCents+cents;
   if(!Number.isSafeInteger(cents)||!Number.isSafeInteger(next)||!matchesCents(row.total,cents))centComparable=false;
   else observedCents=next;
  }
  let bad=false;
  const total=g.count?g.total:null;
  if(!matchesCents(row.total,total)){totalViolations++;bad=true;note({id,kind:'total',expected:total===null?null:total/100,observed:row.total});}
  for(const method of paymentMethods){const cents=g.count?g.methods[method]:null;
   if(!matchesCents(row.methods[method],cents)){methodViolations++;bad=true;
    note({id,kind:'method',method,expected:cents===null?null:cents/100,observed:row.methods[method]});}}
  if(bad)affectedOrders++;
 }
 for(const id of observed.keys())if(!groups.has(id)){unexpectedOrders++;note({id,kind:'unexpected order'});}
 const globalTotalMatches=missingOrders===0&&unexpectedOrders===0&&centComparable&&observedCents===expectedCents;
 return {scope:'Integer-cent payment sums grouped by order. Missing payment groups use left-join nulls. Input issues require review.',
  orders:orders.length,payments:payments.length,orphanPayments,unknownMethods,missingOrders,unexpectedOrders,
  totalViolations,methodViolations,affectedOrders,expectedCents,observedDollars,
  observedCents:centComparable?observedCents:null,globalTotalMatches,inputWitnesses,
  inputWitnessesTruncated:inputWitnessCount>12,witnessesTruncated:witnessCount>12,
  aggregateMasksViolations:globalTotalMatches&&(totalViolations>0||methodViolations>0),witnesses,
  requiresHumanReview:!!(orphanPayments||unknownMethods||missingOrders||unexpectedOrders||totalViolations||methodViolations)};
}
