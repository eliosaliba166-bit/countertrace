// Evidence review for a declared one-to-one payment projection in integer cents.
// The reference is supplied by the caller and is never assumed to be authentic.
export function reviewPaymentBoundary(packet){
 if(!packet||packet.contract!=='one-to-one-cents')throw Error('Expected one-to-one-cents contract');
 const snapshots={};
 for(const name of ['source','output','reference']){
  if(name==='reference'&&packet[name]==null)continue;
  const s=packet[name];
  if(!s||typeof s.asOf!=='string'||!s.asOf.length||s.asOf.length>100||
   !Array.isArray(s.rows)||s.rows.length>10000)throw Error('Invalid '+name+' snapshot');
  const rows=new Map();
  for(const row of s.rows){
   if(!row||typeof row.id!=='string'||!row.id.length||row.id.length>200||
    !Number.isSafeInteger(row.cents)||Math.abs(row.cents)>1e12||rows.has(row.id))
    throw Error('Invalid or duplicate row in '+name);
   rows.set(row.id,row.cents);
  }
  snapshots[name]={asOf:s.asOf,rows};
 }
 const scope='Observed differences under a declared one-to-one cents contract. Snapshot completeness, alignment and reference independence require human verification.';
 if(new Set(Object.values(snapshots).map(s=>s.asOf)).size!==1)
  return {state:'abstain',reason:'Snapshot time labels differ',scope};
 function compare(expected,actual){
  const ids=[...new Set([...expected.keys(),...actual.keys()])].sort();
  return ids.filter(id=>expected.get(id)!==actual.get(id)).map(id=>({
   id,expected:expected.get(id)??null,actual:actual.get(id)??null,
   kind:!expected.has(id)?'unexpected':!actual.has(id)?'missing':'value mismatch'
  }));
 }
 const sourceDifferences=snapshots.reference?compare(snapshots.reference.rows,snapshots.source.rows):null;
 const transformDifferences=compare(snapshots.source.rows,snapshots.output.rows);
 const sourceMismatch=sourceDifferences===null?null:sourceDifferences.length>0;
 const transformMismatch=transformDifferences.length>0;
 const finding=sourceMismatch===null?(transformMismatch?'transformation mismatch observed':'reference needed'):
  sourceMismatch&&transformMismatch?'both boundaries differ':
  sourceMismatch?'source differs from reference':
  transformMismatch?'transformation mismatch observed':'no differences observed';
 const cap=100;
 return {state:'review',finding,scope,sourceMismatch,transformMismatch,
  sourceDifferences:sourceDifferences?.slice(0,cap)??null,
  transformDifferences:transformDifferences.slice(0,cap),
  counts:{source:sourceDifferences?.length??null,transform:transformDifferences.length},
  evidenceTruncated:(sourceDifferences?.length??0)>cap||transformDifferences.length>cap,
  next:sourceMismatch===null?'Obtain an independent, time-aligned reference.':
   sourceMismatch?'Verify source differences against the independent reference and inspect transformation differences.':
   transformMismatch?'Inspect the transformation for the listed record IDs.':
   'No mismatch in the supplied snapshots. Verify coverage before closing.'};
}
