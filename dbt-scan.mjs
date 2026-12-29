import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {runRelationalContract} from './relational-contract.mjs';

const sqlFiles=(dir)=>fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&&x.name.endsWith('.sql')).map(x=>path.join(x.parentPath,x.name)).sort();
function changedFiles(dir,base){try{const root=execFileSync('git',['rev-parse','--show-toplevel'],{cwd:dir,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();const relative=path.relative(root,dir)||'.';const out=execFileSync('git',['diff','--name-only',base,'--',relative],{cwd:root,encoding:'utf8'});return out.split(/\r?\n/).filter(Boolean).map(x=>path.resolve(root,x)).filter(x=>x.startsWith(path.resolve(dir)+path.sep)&&x.endsWith('.sql'));}catch{return null;}}
function sarif(results){return {version:'2.1.0','$schema':'https://json.schemastore.org/sarif-2.1.0.json',runs:[{tool:{driver:{name:'Countertrace',informationUri:'https://example.invalid/countertrace',rules:[{id:'CT001',name:'SQLContractCounterexample'},{id:'CT002',name:'SQLContractAbstention'},{id:'CT003',name:'UnsupportedSQL'}]}},results:results.filter(x=>x.verdict!=='VERIFIED_WITHIN_BOUNDS').map(x=>({ruleId:x.verdict==='COUNTEREXAMPLE_FOUND'?'CT001':x.verdict==='UNSUPPORTED'?'CT003':'CT002',level:x.verdict==='COUNTEREXAMPLE_FOUND'?'error':'warning',message:{text:`${x.verdict}: ${x.reason??x.model}`},locations:[{physicalLocation:{artifactLocation:{uri:x.model}}}]}))}]};}
export function scanDbtProject(directory,{base=null,all=false,outputDir=directory}={}){
 const dir=path.resolve(directory);if(!fs.statSync(dir).isDirectory())throw Error('dbt project path must be a directory');let files=all?sqlFiles(dir):base?changedFiles(dir,base):null;if(files===null)files=sqlFiles(dir);
 const rel=(file)=>path.relative(dir,file).replaceAll('\\','/'),configPath=path.join(dir,'countertrace.contracts.json'),config=fs.existsSync(configPath)?JSON.parse(fs.readFileSync(configPath,'utf8')):{};
 const results=files.map(file=>{const model=rel(file),sql=fs.readFileSync(file,'utf8'),contract=config.models?.[model]??config[model];if(!contract)return {model,verdict:'ABSTAINED',reason:'inferred, review: no explicit countertrace contract; automatic expected behavior is not inferred'};
  if(typeof contract.expectedSql!=='string'||!contract.fixtures)return {model,verdict:'ABSTAINED',reason:'contract requires expectedSql and fixture tables'};
  try{const result=runRelationalContract({sql,contract,fixtures:contract.fixtures});return {model,verdict:result.verdict,reason:result.reason,receiptHash:result.receipt.hash,actualRows:result.actualRows,expectedRows:result.expectedRows};}
  catch(error){return {model,verdict:'UNSUPPORTED',reason:String(error.message).startsWith('unsupported construct:')?error.message:`unsupported construct: ${error.message}`};}
 });
 const report={schemaVersion:1,project:dir,base:base??null,filesScanned:files.length,counts:Object.fromEntries(['COUNTEREXAMPLE_FOUND','VERIFIED_WITHIN_BOUNDS','ABSTAINED','UNSUPPORTED'].map(v=>[v,results.filter(x=>x.verdict===v).length])),results};
 fs.mkdirSync(outputDir,{recursive:true});fs.writeFileSync(path.join(outputDir,'countertrace-scan.sarif'),JSON.stringify(sarif(results),null,2)+'\n');fs.writeFileSync(path.join(outputDir,'countertrace-scan.md'),`# Countertrace scan\n\nFiles scanned: ${report.filesScanned}. Explicit contracts only; inferred behavior is marked for review.\n\n| Model | Verdict | Reason |\n|---|---|---|\n${results.map(x=>`| ${x.model} | ${x.verdict} | ${(x.reason??'').replaceAll('|','\\|')} |`).join('\n')}\n`);
 return report;
}
