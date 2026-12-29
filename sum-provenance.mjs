// Recorded many-to-one integer-cent sums. Each source must contribute once to
// its declared group. This contract excludes splits and derived contributions.
export function auditSumProvenance({sources,edges,outputs}){
 const id=x=>typeof x==='string'&&x.trim().length>0&&x.length<=120;
 const cents=x=>Number.isSafeInteger(x)&&Math.abs(x)<=1e12;
 if(!Array.isArray(sources)||!sources.length||sources.length>50000||
  !Array.isArray(edges)||edges.length>100000||!Array.isArray(outputs)||outputs.length>50000)
  throw Error('Invalid provenance input or size');
 const source=new Map(),expected=new Map(),observed=new Map(),seen=new Map();
 const add=(map,key,n)=>{
  const next=(map.get(key)??0)+n;
  if(!Number.isSafeInteger(next))throw Error('Sum exceeds safe integer range');
  map.set(key,next);
 };
 for(const s of sources){
  if(!s||!id(s.id)||!id(s.group)||!cents(s.cents)||source.has(s.id))throw Error('Invalid or duplicate source');
  source.set(s.id,s);add(expected,s.group,s.cents);
 }
 for(const o of outputs){
  if(!o||!id(o.id)||!Number.isSafeInteger(o.cents)||observed.has(o.id))throw Error('Invalid or duplicate output');
  observed.set(o.id,o.cents);
 }
 const counts={unknownSources:0,unknownOutputs:0,duplicateContributions:0,wrongGroup:0,
  wrongContribution:0,missingSources:0,missingOutputs:0,unexpectedOutputs:0,wrongTotals:0,edgeTotalMismatches:0};
 const witnesses=[];let witnessCount=0;
 const note=(kind,detail)=>{witnessCount++;if(witnesses.length<20)witnesses.push({kind,...detail});};
 const edgeSums=new Map();
 for(const e of edges){
  if(!e||!id(e.sourceId)||!id(e.outputId)||!cents(e.cents))throw Error('Invalid edge');
  const s=source.get(e.sourceId),hasOutput=observed.has(e.outputId);
  if(!s){counts.unknownSources++;note('unknown source',{sourceId:e.sourceId});}
  if(!hasOutput){counts.unknownOutputs++;note('unknown output',{outputId:e.outputId});}
  if(seen.has(e.sourceId)){counts.duplicateContributions++;note('duplicate contribution',{sourceId:e.sourceId});}
  seen.set(e.sourceId,true);
  if(s&&s.group!==e.outputId){counts.wrongGroup++;note('wrong group',{sourceId:s.id,expected:s.group,observed:e.outputId});}
  if(s&&s.cents!==e.cents){counts.wrongContribution++;note('wrong contribution',{sourceId:s.id,expected:s.cents,observed:e.cents});}
  add(edgeSums,e.outputId,e.cents);
 }
 for(const s of sources)if(!seen.has(s.id)){counts.missingSources++;note('missing source',{sourceId:s.id});}
 for(const [group,want] of expected){
  if(!observed.has(group)){counts.missingOutputs++;note('missing output',{group});continue;}
  if(observed.get(group)!==want){counts.wrongTotals++;note('wrong total',{group,expected:want,observed:observed.get(group)});}
 }
 for(const [group,actual] of observed){
  if(!expected.has(group)){counts.unexpectedOutputs++;note('unexpected output',{group});}
  if((edgeSums.get(group)??0)!==actual){counts.edgeTotalMismatches++;note('edge sum mismatch',{group,edgeSum:edgeSums.get(group)??0,observed:actual});}
 }
 const totalsPass=!(counts.missingOutputs||counts.unexpectedOutputs||counts.wrongTotals);
 const requiresHumanReview=Object.values(counts).some(Boolean);
 return {scope:'Recorded one-contribution-per-source integer-cent sums. Supplied lineage is not authenticated.',
  counts,totalsPass,totalsMaskLineageIssues:totalsPass&&requiresHumanReview,
  requiresHumanReview,witnesses,witnessesTruncated:witnessCount>witnesses.length};
}

export function sumProvenanceExample(){
 return {sources:[{id:'p1',group:'A',cents:1000},{id:'p2',group:'A',cents:500},
  {id:'p3',group:'B',cents:700}],
  edges:[{sourceId:'p1',outputId:'A',cents:1100},{sourceId:'p2',outputId:'A',cents:400},
   {sourceId:'p3',outputId:'B',cents:700}],
  outputs:[{id:'A',cents:1500},{id:'B',cents:700}]};
}
