// Compare group multiplicities with nulls treated as ordinary group values.
export function auditGroupCounts({a,b,columns,observedFailures=null}){
 if(!Number.isInteger(columns)||columns<1||columns>8||!Array.isArray(a)||!Array.isArray(b)||
  a.length>100000||b.length>100000||!(observedFailures===null||Number.isSafeInteger(observedFailures)&&observedFailures>=0))
  throw Error('Invalid group count input');
 const groups=new Map();
 for(const [side,rows] of [['a',a],['b',b]])for(const row of rows){
  if(!Array.isArray(row)||row.length!==columns||row.some(v=>v!==null&&(typeof v!=='string'||v.length>120)))
   throw Error('Expected fixed-width text or null group keys');
  const key=JSON.stringify(row);
  if(!groups.has(key))groups.set(key,{key:row,a:0,b:0});
  groups.get(key)[side]++;
 }
 let expected=0,nullSensitive=0;const witnesses=[];
 for(const g of groups.values()){
  const diff=Math.abs(g.a-g.b),legacy=g.key.includes(null)?g.a+g.b:diff;
  expected+=diff;nullSensitive+=legacy;
  if(diff||legacy!==diff)witnesses.push({...g,expectedDifference:diff,nullSensitiveDifference:legacy});
 }
 witnesses.sort((x,y)=>JSON.stringify(x.key)<JSON.stringify(y.key)?-1:1);
 const explanation=observedFailures===null?'No observed test result supplied':
  observedFailures===expected?'Observed result agrees with null-safe group counts':
  observedFailures===nullSensitive&&nullSensitive!==expected?'Observed result is consistent with null-sensitive equality':
  'Observed result is unexplained by these two comparisons';
 return {expectedDifference:expected,nullSensitiveDifference:nullSensitive,observedFailures,explanation,
  witnesses:witnesses.slice(0,12),witnessesTruncated:witnesses.length>12,
  scope:'Declared text/null groups only. Inspect compiled SQL and capture provenance before attributing a cause.'};
}
