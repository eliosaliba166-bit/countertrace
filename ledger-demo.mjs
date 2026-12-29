import {runAgentArena} from './agent-arena.mjs';import {appendOutcome,autonomyFor} from './governance-ledger.mjs';
const report=await runAgentArena();
console.log(`Arena outcomes: ${report.results.length}; local governance policy mechanism (not a safety guarantee):`);let ledger={schemaVersion:1,entries:[]};for(let i=0;i<6;i++)ledger=appendOutcome(ledger,{agent:'bounded-agent',outcome:'approved',changeId:`c${i}`,intentRegion:true});ledger=appendOutcome(ledger,{agent:'violating-agent',outcome:'approval revoked'});console.log(`bounded-agent: ${autonomyFor(ledger,'bounded-agent').level}; violating-agent: ${autonomyFor(ledger,'violating-agent').level}`);
for(const row of report.results)console.log(`${row.agent}: ${row.verdict}`);
