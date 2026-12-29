import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {runIncrementalAgent} from './incremental-agent.mjs';
import {sqlIncremental} from './incremental-study.mjs';
const read=n=>readFile(new URL(n,import.meta.url));
const initial=JSON.parse(await read('example-incremental-issue.json'));
const sourceSql=(await read('example-compiled-merge.sql')).toString('utf8');
const scenarios=[];
for(const truth of ['append','sql-equals-replace','sql-equals-add']){
 const observe=({initial,incoming})=>sqlIncremental(truth,initial,incoming);
 const plain=await runIncrementalAgent(initial,observe);
 const guided=await runIncrementalAgent(initial,observe,{sourceSql});
 scenarios.push({truth,plain:{state:plain.state,calls:plain.calls,compatible:plain.compatible},
  guided:{state:guided.state,calls:guided.calls,compatible:guided.compatible}});
}
const hash=b=>createHash('sha256').update(b).digest('hex');
const sourceHashes=Object.fromEntries(await Promise.all(['incremental-agent.mjs','dbt-merge-evidence.mjs',
 'example-compiled-merge.sql','example-incremental-issue.json','incremental-study.mjs']
 .map(async n=>[n,hash(await read(n))])));
const result={scope:'Synthetic compiled SQL fixture and SQLite tools. Source matches one declared behavior. No dbt execution or production validation.',
 sourceHashes,scenarios};
const path=new URL('SOURCE-AGENT-EVIDENCE.json',import.meta.url);
if(process.argv.includes('--write'))await writeFile(path,JSON.stringify(result,null,2)+'\n');
else if(JSON.stringify(JSON.parse(await read('SOURCE-AGENT-EVIDENCE.json')))!==JSON.stringify(result))
 throw Error('Source-agent evidence mismatch');
console.log(JSON.stringify(scenarios));
