// Analyst estimates in order architecture, originality, utility, execution (1–5).
export const groups = {
 'Data engineering': [
 ['Countertrace — active probes for silent ETL drift','4545'],
 ['Schema migration rehearsal','4444'],['Duplicate event lineage explorer','4345'],['CSV column semantic matcher','3335'],['Freshness incident planner','4344'],['Dataset license inventory','3334'],['Pipeline null-pattern monitor','3435'],['Backfill impact estimator','4443'],['Data lineage question assistant','3334'],['Join cardinality verifier','4445']],
 'Accessibility': [
 ['Keyboard journey tester','4444'],['Caption timing auditor','3435'],['Contrast regression explorer','3435'],['Screen-reader form simulator','4443'],['Plain-language form reviewer','3335'],['Accessible chart navigator','4443'],['Document reading-order checker','4344'],['Audio description cue editor','3344'],['Focus-trap reproducer','4444'],['Alt-text evidence reviewer','3345']],
 'Education': [
 ['Concept misconception mapper','3444'],['Practice item ambiguity tester','4344'],['Study schedule optimizer','3335'],['Lecture question organizer','3235'],['Rubric consistency reviewer','4344'],['Learning gap planner','3334'],['Lab instruction dependency map','4344'],['Peer feedback organizer','3235'],['Quiz coverage explorer','3335'],['Offline revision card builder','2235']],
 'Operations': [
 ['Shift handover evidence checker','4344'],['Queue bottleneck simulator','4443'],['Inventory exception explainer','4344'],['Return reason clustering desk','3335'],['Delivery window planner','4443'],['Maintenance note organizer','3334'],['Incident timeline assembler','4344'],['SLA exception auditor','4344'],['Capacity what-if planner','4443'],['Purchase order mismatch checker','4345']],
 'Climate': [
 ['Building energy unit auditor','4444'],['Water usage anomaly explorer','3444'],['Food waste batch planner','3443'],['Solar estimate assumptions checker','4344'],['Transit schedule gap explorer','3434'],['Emissions factor provenance desk','4344'],['Recycling label explainer','3334'],['Cooling demand simulator','4443'],['Rainwater capture planner','3435'],['Repairability comparison tool','3334']],
 'Developer tools': [
 ['API contract mutation explorer','4444'],['Dependency upgrade rehearsal','4443'],['Flaky test isolation planner','4444'],['Error message clustering','3335'],['PR summary assistant','3235'],['Config default auditor','4345'],['Build cache miss inspector','4344'],['Release note generator','3235'],['Documentation example runner','4344'],['Database migration rollback planner','4443']],
 'Civic services': [
 ['Application evidence checklist','3335'],['Public notice change tracker','3345'],['Service eligibility explainer','3334'],['Permit queue simulator','3443'],['Form field accessibility audit','4344'],['Budget table provenance viewer','4344'],['Meeting action ledger','3335'],['Transit alert translator','3334'],['Complaint routing desk','3335'],['Document version comparison','4344']],
 'Commerce': [
 ['Invoice mismatch reviewer','4345'],['Return policy scenario tester','4344'],['Product catalog consistency check','4344'],['Order cancellation simulator','3443'],['Supplier quote normalizer','3335'],['Stockout cause explorer','4344'],['Receipt categorizer','3235'],['Promotion rule tester','4344'],['Shipment exception tracker','3335'],['Catalog unit converter','3335']],
 'Research': [
 ['Experiment reproducibility checker','4444'],['Citation claim evidence mapper','4344'],['Dataset split leakage finder','4444'],['Literature topic organizer','3335'],['Statistical assumption reviewer','4443'],['Parameter sensitivity explorer','4444'],['Research note timeline','3235'],['Chart source reconciliation','4344'],['Experiment budget planner','3434'],['Survey response consistency check','4344']],
 'Community': [
 ['Volunteer shift planner','3444'],['Donation receipt organizer','3335'],['Food pantry stock planner','3443'],['Community event access map','3444'],['Language resource finder','3334'],['Neighborhood issue deduplicator','4344'],['Library return scheduler','3335'],['Shared equipment booking checker','4344'],['Emergency supply inventory viewer','3444'],['Local repair directory','3235']]
};
export function rank() {
 const weights=[.35,.25,.25,.15];
 return Object.entries(groups).flatMap(([domain,rows])=>rows.map(([name,ratings])=>{
  const values=[...ratings].map(Number);
  return {domain,name,ratings:values,score:Math.round(values.reduce((s,v,i)=>s+v*weights[i],0)*20)/10};
 })).sort((a,b)=>b.score-a.score || a.name.localeCompare(b.name));
}
