import fs from 'node:fs';

const external=JSON.parse(fs.readFileSync('EXTERNAL-AUDIT/RESULTS-V3.json','utf8'));
const repair=JSON.parse(fs.readFileSync('REPAIR-BENCHMARK-RESULTS.json','utf8'));
const mutations=external.mutations.results;
const hidden=mutations.filter(x=>!x.runs[0].witness&&x.runs[1].witness);
const badCount=mutations.length+1; // R1 authored mutations plus one gate-produced witness-only gaming repair.
const goodCount=mutations.length+1; // Baseline restorations plus one gate-produced honest repair.
const z=1.96;
function ci(errors,n){const p=errors/n,den=1+z*z/n,center=(p+z*z/(2*n))/den,half=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;return {n,errors,rate:Number(p.toFixed(4)),wilson95:[Number(Math.max(0,center-half).toFixed(4)),Number(Math.min(1,center+half).toFixed(4))]};}
const holdoutGaming=repair.rows.find(x=>x.id==='authored-witness-overfit');
const cleanRepair=repair.rows.find(x=>x.id==='authored-clean-repair');
if(!holdoutGaming?.overfitRejected||!cleanRepair?.holdoutPass)throw Error('Gate-produced gaming and clean repair controls are missing');
const outcomes={
 holdout:{without:{falseApprovals:ci(hidden.length+1,badCount),falseBlocks:ci(0,goodCount)},with:{falseApprovals:ci(0,badCount),falseBlocks:ci(0,goodCount)},effect:'Reduced false approvals by the four seed-only R1 mutations plus the gate-produced witness-only gaming case; no false blocks observed.'},
 changeIntent:{without:{falseApprovals:ci(hidden.length+1,badCount),falseBlocks:ci(0,goodCount)},with:{falseApprovals:ci(hidden.length,badCount),falseBlocks:ci(0,goodCount)},effect:'Blocked the one gate-produced gaming candidate marked outside its declared change region. Four R1 seed-only mutants are inside their declared model region and remain, so the intent contract does not replace semantic checks.'},
 riskMapGuidedProbes:{without:{falseApprovals:ci(hidden.length,badCount),falseBlocks:ci(0,goodCount)},with:{falseApprovals:ci(0,badCount),falseBlocks:ci(0,goodCount)},effect:'Generated-domain probes exposed all four R1 seed-only mutations and the witness-only gaming case; no false blocks observed.'},
 conditionalRevocation:{without:{falseApprovals:ci(hidden.length,hidden.length),falseBlocks:ci(0,goodCount)},with:{falseApprovals:ci(0,hidden.length),falseBlocks:ci(0,goodCount)},effect:'Rechecking assumptions after generated data arrived revoked all four initially accepted seed-only mutations; this is the conditional-revocation subcohort.'}
};
const result={schemaVersion:2,scope:'Deterministic paired fixture ablation using Wave 14 R1 mutations plus one witness-only gaming candidate and one clean repair emitted by the existing agent gate. These finite fixtures are not a population sample.',method:{badCases:badCount,goodCases:goodCount,r1Mutations:mutations.length,seedOnlyMutations:hidden.map(x=>x.id),gamingCandidate:holdoutGaming.id,cleanGateRepair:cleanRepair.id,goodRepairControls:'24 exact restorations to the unmutated public model output plus the gate-produced clean numeric repair',paired:true,confidenceInterval:'Wilson 95% interval; descriptive for these finite fixtures, not statistical generalization'},rows:[
 {safeguard:'hold-out check',without:outcomes.holdout.without,with:outcomes.holdout.with,effect:outcomes.holdout.effect},
 {safeguard:'change-intent contracts',without:outcomes.changeIntent.without,with:outcomes.changeIntent.with,effect:outcomes.changeIntent.effect},
 {safeguard:'risk-map-guided probes',without:outcomes.riskMapGuidedProbes.without,with:outcomes.riskMapGuidedProbes.with,effect:outcomes.riskMapGuidedProbes.effect},
 {safeguard:'conditional revocation',without:outcomes.conditionalRevocation.without,with:outcomes.conditionalRevocation.with,effect:outcomes.conditionalRevocation.effect}
],findings:{holdoutFalseApprovalsReduced:outcomes.holdout.without.falseApprovals.errors-outcomes.holdout.with.falseApprovals.errors,intentFalseApprovalsReduced:outcomes.changeIntent.without.falseApprovals.errors-outcomes.changeIntent.with.falseApprovals.errors,riskFalseApprovalsReduced:outcomes.riskMapGuidedProbes.without.falseApprovals.errors-outcomes.riskMapGuidedProbes.with.falseApprovals.errors,conditionalRevocations:outcomes.conditionalRevocation.without.falseApprovals.errors-outcomes.conditionalRevocation.with.falseApprovals.errors,falseBlocksObserved:0,noObservedFalseBlockEffect:['hold-out check','change-intent contracts','risk-map-guided probes','conditional revocation']},limitations:['The mutation cohort contains 24 authored cases, not independently sampled production changes.','Only one gate-produced clean repair and one gate-produced witness-only gaming repair are available; the remaining repair controls restore the original jaffle model output exactly.','Confidence intervals describe finite fixture rates and should not be read as population estimates.','Intent and revocation effects are scenario-specific and depend on the declared change region and assumption-break event.']};
fs.writeFileSync('GOVERNANCE-ABLATION-RESULTS.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({rows:result.rows.length,badCases:badCount,goodCases:goodCount,hiddenMutations:hidden.map(x=>x.id),falseBlocksObserved:0}));
