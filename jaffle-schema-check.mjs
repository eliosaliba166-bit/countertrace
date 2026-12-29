// A narrow translation of the published Jaffle orders schema tests.
// This is not dbt execution. The relationships test is outside this scope.
const methods=['credit_card_amount','coupon_amount','bank_transfer_amount','gift_card_amount'];
const statuses=new Set(['placed','shipped','completed','return_pending','returned']);
export function checkJaffleOrderSchema(rows){
 if(!Array.isArray(rows))throw Error('Expected order rows');
 const checks={orderIdUnique:0,orderIdNotNull:0,customerIdNotNull:0,statusAccepted:0,
  amountNotNull:0,...Object.fromEntries(methods.map(m=>[m+'NotNull',0]))};
 const ids=new Set();
 for(const row of rows){
  if(row.order_id==null)checks.orderIdNotNull++;
  else if(ids.has(row.order_id))checks.orderIdUnique++;
  else ids.add(row.order_id);
  if(row.customer_id==null)checks.customerIdNotNull++;
  if(row.status!=null&&!statuses.has(row.status))checks.statusAccepted++;
  if(row.amount==null)checks.amountNotNull++;
  for(const m of methods)if(row[m]==null)checks[m+'NotNull']++;
 }
 return {rows:rows.length,violations:Object.values(checks).reduce((a,b)=>a+b,0),checks};
}
