import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
import {auditBatchRuns,minimizeBatchWitness} from './batch.mjs';
const [python,...flags]=process.argv.slice(2);
if(!python){console.error('Usage: node pandas-check.mjs <trusted-python-executable> [--save]');process.exit(1);}
const script=fileURLToPath(new URL('./pandas-observations.py',import.meta.url));
const child=spawnSync(python,['-I','-B',script],{encoding:'utf8',timeout:60000,maxBuffer:4*1024*1024});
if(child.error||child.status!==0){
 console.error('Local pandas check failed. Ensure the selected Python has pandas and numpy installed.');
 if(child.error)console.error(child.error.message);
 else if(child.stderr)console.error(child.stderr.trim());
 process.exit(1);
}
const observed=JSON.parse(child.stdout);
const summarize=runs=>{
 const r=auditBatchRuns(runs,{scale:60});
 return {runs:runs.length,observations:r.count,status:r.status,
  violations:r.violations.length,conflicts:r.conflicts.length,unstableRuns:r.unstableRuns.length};
};
const summarizeCases=cases=>Object.fromEntries(['native','scalar','vector'].map(mode=>{
 const reports=cases.map(c=>summarize(c[mode]));
 return [mode,{cases:reports.length,withViolations:reports.filter(r=>r.violations>0).length,
  withConflicts:reports.filter(r=>r.conflicts>0).length,
  unstable:reports.filter(r=>r.unstableRuns>0).length}];
}));
const lookup=new Map(observed.subsequences.map(r=>[JSON.stringify(r.inputs),r.outputs]));
const replay=xs=>{
 const values=lookup.get(JSON.stringify(xs));
 if(!values)throw Error('Subsequence was not recorded');
 return values;
};
const witness=minimizeBatchWitness(replay,observed.witnessInputs,{maxCalls:128});
const result={source:'https://github.com/pandas-dev/pandas/issues/64044',
 scope:'Actual local pandas execution. Scalar and bounded integer-nanosecond paths are local workarounds, not upstream fixes. Witness reduction replays recorded subsequences. This does not establish the root cause or historical version behavior.',
 pandas:observed.pandas,numpy:observed.numpy,
 historicalUnits:{source:'https://github.com/pandas-dev/pandas/issues/12136',observations:observed.historicalUnits,
  note:'Current local behavior is recorded. The historical report does not establish a current bug.'},
 issueCases:observed.issueCases.map(c=>({whole:c.native[0],native:summarize(c.native),scalar:summarize(c.scalar),vector:summarize(c.vector)})),
 generated:summarizeCases(observed.generated),
 timings:observed.timings,
 precision:observed.precision,
 witness:{state:witness.state,replayCalls:witness.calls,result:witness.witness}};
console.log(JSON.stringify(result,null,2));
if(flags.includes('--save'))await writeFile(new URL('./PANDAS-EVIDENCE.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
