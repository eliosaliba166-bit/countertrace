import {spawnSync} from 'node:child_process';
const steps=[['terminal demo',['tools/demo.mjs']],['scripted arena',['arena-demo.mjs']],['ledger evidence',['ledger-demo.mjs']],['CI proof replay',['ci-proof-run.mjs']]];
for(const [label,script] of steps){console.log(`\n=== ${label} ===`);const p=spawnSync(process.execPath,script,{encoding:'utf8',windowsHide:true});if(p.stdout)process.stdout.write(p.stdout);if(p.stderr)process.stderr.write(p.stderr);if(p.status!==0)process.exit(p.status??1);}
