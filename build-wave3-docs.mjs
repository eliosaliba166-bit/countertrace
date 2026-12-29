import fs from 'node:fs';
const results=JSON.parse(fs.readFileSync(new URL('./REAL-BUG-CORPUS/RESULTS.json',import.meta.url),'utf8'));
const stress=JSON.parse(fs.readFileSync(new URL('./DBT-PROBE-STRESS.json',import.meta.url),'utf8'));
const fmt=x=>(x*100).toFixed(2)+'%';
const lines=['# Benchmark results','',`Generated from REAL-BUG-CORPUS/RESULTS.json (${results.generatedUtc}) and DBT-PROBE-STRESS.json.`, '', '## Frozen real-bug corpus','',`Coverage: ${results.reviewed} reviewed, ${results.runnable} runnable, ${results.notRunnable} not runnable, ${results.excluded} excluded.`, '', '| Policy | B=2 | B=4 | B=8 |','|---|---:|---:|---:|'];
for(const p of results.policies){const cells=[2,4,8].map(b=>{const r=results.rows.find(x=>x.policy===p&&x.budget===b);return `${r.detected}/${r.total} (${fmt(r.wilson95[0])}–${fmt(r.wilson95[1])})`;});lines.push(`| ${p} | ${cells.join(' | ')} |`);}
const random=results.rows.filter(x=>x.policy==='Random probing (100 seeds)').map(x=>`${x.successfulSeedRuns}/${x.seedRuns} at B=${x.budget}`).join(', ');
lines.push('');
lines.push(`Random successful seed runs: ${random}. Countertrace ties boundary-value probing and constant-seeding at all three budgets (7/7 each); the real-bug comparison has no case-level Countertrace loss.`);
lines.push('','This is a small frozen set of seven runnable cases from a shared-author extraction. It does not establish generalization, production benefit, or relative performance against the projects in COMPARISON.md.','','## Synthetic stress comparison','',stress.scope,'','| Regime | Cases | Learned top-1 | Heuristic top-1 | Learned bits/cost | Heuristic bits/cost | Oracle bits/cost |','|---|---:|---:|---:|---:|---:|---:|');
for(const g of stress.groups)lines.push(`| ${g.regime} | ${g.cases} | ${g.learnedTop1}/${g.cases} | ${g.heuristicTop1}/${g.cases} | ${g.costAwareLearned.toFixed(3)} | ${g.costAwareHeuristic.toFixed(3)} | ${g.oracleBitsPerCost.toFixed(3)} |`);
lines.push('', 'This synthetic DAG study concerns test selection for incident diagnosis, not SQL transform verification. It is reported separately and must not be combined with the real-bug corpus as if they were one benchmark.', '');
fs.mkdirSync(new URL('./docs/',import.meta.url),{recursive:true});
fs.writeFileSync(new URL('./docs/BENCHMARK.md',import.meta.url),lines.join('\n'));
