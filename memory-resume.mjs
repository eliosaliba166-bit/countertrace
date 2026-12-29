import {readFileSync} from 'node:fs';
import {restoreIncidentMemory} from './incident-memory.mjs';
import {contracts,fixture} from './core.mjs';
import {runDiagnosticAgent} from './agent.mjs';
// Trusted local demo only. Snapshot is supplied on stdin by memory-demo.mjs.
const input=readFileSync(0,'utf8');
if(input.length>1000000)throw Error('Snapshot too large');
const memory=restoreIncidentMemory(JSON.parse(input)),c=contracts.temperature;
const result=runDiagnosticAgent(c,x=>fixture(c,'missing offset',x),{memory});
console.log(JSON.stringify({incident:result.agent.incident,state:result.agent.state}));
