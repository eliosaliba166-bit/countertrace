import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomInt} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {contracts,fixtures,fixture,diagnose,auditRecords,createContract} from './core.mjs';
import {pipelineScenarios,simulatedPipeline} from './pipeline.mjs';
import {runDiagnosticAgent} from './agent.mjs';
import {createIncidentMemory} from './incident-memory.mjs';
import {runIsolatedDiagnostic} from './isolation.mjs';
import {auditCohorts,csvRecords} from './cohort-audit.mjs';
import {batchScenario,reportedPandasExample} from './batch.mjs';
import {reviewBatchEvidence} from './batch-panel.mjs';
import {localRequestAllowed,pageSecurityHeaders} from './local-security.mjs';
import {studyPlan,scoreStudySession} from './study.mjs';
import {budgetedExample} from './budgeted-pipeline.mjs';
import {auditLineage,lineageExample} from './lineage.mjs';
import {importLineageCsv} from './lineage-csv.mjs';
import {auditOrderAggregates} from './aggregate-audit.mjs';
import {createCsvAudit} from './audit-csv.mjs';
import {auditSumProvenance,sumProvenanceExample} from './sum-provenance.mjs';
import {auditTickSum,auditTickGroups} from './tick-audit.mjs';
import {runIncidentDemo} from './incident-demo.mjs';
import {assessLineage} from './lineage-agent.mjs';
import {runDomainDemo} from './domain-demo.mjs';
const html=await readFile(new URL('./index.html',import.meta.url));
const securityHeaders=pageSecurityHeaders(html);
const studyHtml=await readFile(new URL('./study.html',import.meta.url));
const studyHeaders=pageSecurityHeaders(studyHtml);
const jaffleLineage=await readFile(new URL('./jaffle-lineage-example.json',import.meta.url));
const cohortExample=await readFile(new URL('./cohort-example.csv',import.meta.url),'utf8');
const incidentMemory=createIncidentMemory();
const pandasEvidence=await readFile(new URL('./PANDAS-EVIDENCE.json',import.meta.url));
const pythonEvidence=await readFile(new URL('./PYTHON-INTEGRATION-EVIDENCE.json',import.meta.url));
const repairEvidence=await readFile(new URL('./PYTHON-REPAIR-EVIDENCE.json',import.meta.url));
const performanceEvidence=await readFile(new URL('./PYTHON-PERFORMANCE-EVALUATION.json',import.meta.url));
const numpyEvidence=await readFile(new URL('./NUMPY-EVIDENCE.json',import.meta.url));
const numpyAgentEvidence=await readFile(new URL('./NUMPY-AGENT-EVIDENCE.json',import.meta.url));
const runFile=promisify(execFile);
const referencePath=fileURLToPath(new URL('./jaffle-check.mjs',import.meta.url));
const aggregatePath=fileURLToPath(new URL('./aggregate-jaffle.mjs',import.meta.url));
let aggregateInFlight=null;
function runAggregateReference(){
 if(!aggregateInFlight)aggregateInFlight=runFile(process.execPath,[aggregatePath],{timeout:10000,maxBuffer:65536})
  .then(({stdout})=>JSON.parse(stdout)).finally(()=>{aggregateInFlight=null;});
 return aggregateInFlight;
}
function resolveContract(key,custom){
  if(key==='custom')return createContract(custom);
  if(!Object.hasOwn(contracts,key))throw Error('Invalid contract');
  return contracts[key];
}
const server=http.createServer(async(req,res)=>{
  for(const [name,value] of Object.entries(securityHeaders))res.setHeader(name,value);
  res.setHeader('Cache-Control','no-store');
  if(!localRequestAllowed({host:req.headers.host,origin:req.headers.origin,
   fetchSite:req.headers['sec-fetch-site'],method:req.method},server.address().port)){
   res.writeHead(403);return res.end();
  }
  if(req.method==='POST'&&!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')){
   res.writeHead(415);return res.end();
  }
  if(req.method==='POST' && ['/tick-audit','/tick-groups'].includes(req.url)){
   try{
    req.setEncoding('utf8');let body='',bytes=0;
    for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>250000)throw Error('Request too large');body+=chunk;}
    const input=JSON.parse(body),result=req.url==='/tick-groups'?auditTickGroups(input):auditTickSum(input);
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='GET' && req.url==='/incident-story'){
   try{
    const result=await runIncidentDemo();
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(503,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='GET' && req.url==='/healthz'){
   res.writeHead(200,{'Content-Type':'application/json'});
   return res.end(JSON.stringify({status:'ready',service:'Countertrace'}));
  }
  if(req.method==='GET' && req.url==='/study'){
   for(const [name,value] of Object.entries(studyHeaders))res.setHeader(name,value);
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(studyHtml);
  }
  if(req.method==='GET' && req.url.startsWith('/study-plan?')){
   try{
    const order=new URL(req.url,'http://localhost').searchParams.get('order');
    if(!['0','1','2'].includes(order))throw Error('Invalid study order');
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(studyPlan(Number(order))));
   }catch(error){res.writeHead(400);return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/study-score'){
   try{
    let body='';for await(const chunk of req){body+=chunk;if(body.length>16384)throw Error('Request too large');}
    const result=scoreStudySession(JSON.parse(body));
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(400);return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='GET' && req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);}
  if(req.method==='GET' && req.url==='/options'){res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({contracts,fixtures,pipelineScenarios}));}
  if(req.method==='GET' && req.url==='/pandas-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(pandasEvidence);
  }
  if(req.method==='GET' && req.url==='/python-integration-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(pythonEvidence);
  }
  if(req.method==='GET' && req.url==='/python-repair-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(repairEvidence);
  }
  if(req.method==='GET' && req.url==='/python-performance-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(performanceEvidence);
  }
  if(req.method==='GET' && req.url==='/numpy-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(numpyEvidence);
  }
  if(req.method==='GET' && req.url==='/numpy-agent-evidence'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(numpyAgentEvidence);
  }
  if(req.method==='GET' && req.url==='/cohort-example'){
    res.writeHead(200,{'Content-Type':'text/csv; charset=utf-8'});return res.end(cohortExample);
  }
  if(req.method==='GET' && req.url==='/reference'){
    try{
      const {stdout}=await runFile(process.execPath,[referencePath],{timeout:10000,maxBuffer:65536});
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(JSON.parse(stdout)));
    }catch{
      res.writeHead(503,{'Content-Type':'application/json'});
      return res.end(JSON.stringify({error:'Reference harness requires Node.js 22.13+ with SQLite support. Run node jaffle-check.mjs for details.'}));
    }
  }
  if(req.method==='GET' && req.url==='/aggregate-reference'){
    try{const result=await runAggregateReference();
     res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch{res.writeHead(503,{'Content-Type':'application/json'});
     return res.end(JSON.stringify({error:'Aggregate reference requires the local SQLite harness.'}));}
  }
  if(req.method==='GET' && req.url==='/sum-provenance-example'){
   res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(sumProvenanceExample()));
  }
  if(req.method==='POST' && req.url==='/sum-provenance'){
   try{
    req.setEncoding('utf8');let body='',bytes=0;
    for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>2097152)throw Error('Request exceeds 2 MiB');body+=chunk;}
    const result=auditSumProvenance(JSON.parse(body));
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/aggregate-csv'){
    try{
     req.setEncoding('utf8');let body='',bytes=0;
     for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>2097152)throw Error('Request exceeds 2 MiB');body+=chunk;}
     const input=JSON.parse(body);
     if(!input||!['orders','payments','outputs'].every(k=>typeof input[k]==='string'))
      throw Error('Provide three CSV text fields');
     const result=createCsvAudit(input);
     res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/aggregate'){
    try{
     req.setEncoding('utf8');let body='',bytes=0;
     for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>2097152)throw Error('Request exceeds 2 MiB');body+=chunk;}
     const result=auditOrderAggregates(JSON.parse(body));
     res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='GET' && req.url.split('?')[0]==='/batch'){
    const scenario=new URL(req.url,'http://localhost').searchParams.get('scenario');
    // Default to the public report replay for a bare request.
    try{
      const result=scenario?batchScenario(scenario):{state:'reported replay',report:reportedPandasExample()};
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/batch-audit'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>40000)throw Error('Request too large');}
      const {runs,contract}=JSON.parse(body);
      const result=reviewBatchEvidence(runs,contract);
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/pipeline'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('Request too large');}
      const {scenario}=JSON.parse(body);
      const result=simulatedPipeline(scenario);
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/budgeted-pipeline'){
   try{
    let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('Request too large');}
    const {maxCalls}=JSON.parse(body);
    const result=budgetedExample(maxCalls);
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
   }catch(error){res.writeHead(400);return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/audit'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>40000)throw Error('Request too large');}
      const {contract,custom,records}=JSON.parse(body);
      const result=auditRecords(resolveContract(contract,custom),records);
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/diagnose'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('Request too large');}
      const {contract,custom,fault}=JSON.parse(body);
      if(!fixtures.includes(fault))throw Error('Invalid selection');
      const c=resolveContract(contract,custom), {report,agent}=runDiagnosticAgent(c,x=>fixture(c,fault,x),
       {memory:incidentMemory,verificationSeed:randomInt(0,0x100000000)});
      if(!report)throw Error(agent.events.at(-1).detail);
      const result={...report,agent};
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/isolated'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error('Request too large');}
      const {tool}=JSON.parse(body);
      const result=await runIsolatedDiagnostic(contracts.temperature,tool,{timeoutMs:500});
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  if(req.method==='POST' && req.url==='/domain-demo'){
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>128)throw Error('Request too large');}
      const options=JSON.parse(body);if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).length)
       throw Error('This example accepts no options');
      const result=await runDomainDemo();
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='GET' && req.url==='/jaffle-lineage'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(jaffleLineage);
  }
  if(req.method==='GET' && req.url==='/lineage-example'){
    res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(lineageExample()));
  }
  if(req.method==='POST' && req.url==='/lineage-csv'){
    try{
     req.setEncoding('utf8');let body='',bytes=0;
     for await(const chunk of req){bytes+=Buffer.byteLength(chunk);if(bytes>2100000)throw Error('Request too large');body+=chunk;}
     const {csv}=JSON.parse(body),spec=importLineageCsv(csv);
     res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify({spec}));
    }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/lineage'){
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>2000000)throw Error('Request too large');}
      const spec=JSON.parse(body),result={...auditLineage(spec),assessment:assessLineage(spec)};
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(error){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  if(req.method==='POST' && req.url==='/cohorts'){
    if(req.headers.origin && req.headers.origin!==`http://${req.headers.host}`){res.writeHead(403);return res.end();}
    try{
      let body='';for await(const chunk of req){body+=chunk;if(body.length>100000)throw Error('Request too large');}
      const {csv,scale,offset}=JSON.parse(body);
      if(typeof csv!=='string')throw Error('CSV text required');
      const result=auditCohorts(csvRecords(csv),{scale,offset});
      res.writeHead(200,{'Content-Type':'application/json'});return res.end(JSON.stringify(result));
    }catch(e){res.writeHead(400,{'Content-Type':'application/json'});return res.end(JSON.stringify({error:e.message}));}
  }
  res.writeHead(404);res.end();
});
server.requestTimeout=15000;
server.headersTimeout=10000;
server.keepAliveTimeout=5000;
const port=Number(process.argv[2]??process.env.PORT??4281);
if(!Number.isInteger(port)||port<0||port>65535)throw Error('Invalid port');
server.listen(port,'127.0.0.1',()=>console.log('Countertrace http://127.0.0.1:'+server.address().port));
