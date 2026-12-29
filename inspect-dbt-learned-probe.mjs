import {readBoundedUtf8} from './audit-csv.mjs';
import {learnedDbtProbe,costAwareHeuristicProbe} from './dbt-learned-probe.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {robustDbtProbe} from './dbt-robust-probe.mjs';
try{
 const [m,r,...flags]=process.argv.slice(2);
 const guard=flags.includes('--guard'),extra=flags.filter(x=>x!=='--guard');
 if(!m||!r||flags.filter(x=>x==='--guard').length>1||(extra.length&&!(extra.length===2&&extra[0]==='--costs')))
  throw Error('Usage: node inspect-dbt-learned-probe.mjs manifest.json run_results.json [--costs costs.json] [--guard]');
 const [manifest,results]=await Promise.all([m,r].map(async p=>JSON.parse(await readBoundedUtf8(p))));
 const costs=extra.length?JSON.parse(await readBoundedUtf8(extra[1])):undefined;
 const learned=guard?guardedLearnedDbtProbe(manifest,results,{costs}):learnedDbtProbe(manifest,results,{costs}),baseline=costs===undefined?
  robustDbtProbe(manifest,results):costAwareHeuristicProbe(manifest,results,costs);
 console.log(JSON.stringify({scope:'Experimental comparison. Neither test is executed. Search weights are uncalibrated.',
  learned,baseline,sameRecommendation:(learned.recommendation?.test??null)===(baseline.recommendation?.test??null)},null,2));
 if(learned.state==='abstain')process.exitCode=1;
}catch(error){console.error(error.message);process.exitCode=2;}
