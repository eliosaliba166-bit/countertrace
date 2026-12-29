import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const repo=fileURLToPath(new URL('.',import.meta.url));
const run=(cmd,args,cwd)=>spawnSync(cmd,args,{cwd,encoding:'utf8',windowsHide:true});
const git=(args,cwd)=>{const p=run('git',args,cwd);if(p.status!==0)throw Error(`git ${args.join(' ')} failed: ${p.stderr}`);return p.stdout.trim();};
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'countertrace-ci-proof-'));
try{
 git(['init','-b','main'],temp);git(['config','user.email','countertrace-local@example.invalid'],temp);git(['config','user.name','Countertrace Local Proof'],temp);
 fs.mkdirSync(path.join(temp,'models'));
 fs.writeFileSync(path.join(temp,'models','approved.sql'),'select amount from payments');
 const contract={models:{'models/approved.sql':{expectedSql:'select amount from payments',fixtures:{payments:{columns:[{name:'amount',type:'INTEGER'}],rows:[[0],[7],[100]]}}}}};
 fs.writeFileSync(path.join(temp,'countertrace.contracts.json'),JSON.stringify(contract,null,2));
 git(['add','.'],temp);git(['commit','-m','approved base model'],temp);const baseCommit=git(['rev-parse','HEAD'],temp);
 git(['checkout','-b','pull-request'],temp);
 fs.writeFileSync(path.join(temp,'models','approved.sql'),'select amount * 2 as amount from payments');
 git(['add','.'],temp);git(['commit','-m','introduce amount doubling bug'],temp);const badCommit=git(['rev-parse','HEAD'],temp);
 const output=path.join(temp,'countertrace-output'),command=[path.join(repo,'countertrace-cli.mjs'),'scan',temp,'--base','main','--out',output];
 const bad=run(process.execPath,command,repo);const sarif=JSON.parse(fs.readFileSync(path.join(output,'countertrace-scan.sarif'),'utf8'));const badMarkdown=fs.readFileSync(path.join(output,'countertrace-scan.md'),'utf8');
 if(bad.status!==1||!sarif.runs[0].results.some(x=>x.ruleId==='CT001'))throw Error('Bad PR was not blocked with SARIF evidence');
 fs.writeFileSync(path.join(temp,'models','approved.sql'),'select amount + 0 as amount from payments');git(['add','.'],temp);git(['commit','-m','restore amount behavior'],temp);const fixedCommit=git(['rev-parse','HEAD'],temp);
 const good=run(process.execPath,command,repo);const report=fs.readFileSync(path.join(output,'countertrace-scan.md'),'utf8');
 if(good.status!==0||!report.includes('VERIFIED_WITHIN_BOUNDS'))throw Error('Corrected PR did not pass');
 const receipt=JSON.parse(fs.readFileSync(path.join(output,'countertrace-scan.sarif'),'utf8'));
 const stamp=new Date().toISOString();const common={schemaVersion:1,ranLocally:true,githubRun:false,timestampUtc:stamp,baseCommit,badCommit,fixedCommit,command:'node "$GITHUB_ACTION_PATH/countertrace-cli.mjs" scan "$CT_PROJECT" --base "$CT_BASE" (local values: this CLI path, temporary repository, main)'};
 const out=path.join(repo,'docs','ci-proof');fs.mkdirSync(out,{recursive:true});
 fs.writeFileSync(path.join(out,'blocked-run.json'),JSON.stringify({...common,phase:'bad-change',exitCode:bad.status,stdout:bad.stdout,stderr:bad.stderr,sarif,markdown:badMarkdown},null,2)+'\n');
 fs.writeFileSync(path.join(out,'passing-run.json'),JSON.stringify({...common,phase:'corrected-change',exitCode:good.status,stdout:good.stdout,stderr:good.stderr,markdown:report,receipt},null,2)+'\n');
 console.log(JSON.stringify({local:true,baseCommit,badCommit,fixedCommit,badExit:bad.status,correctedExit:good.status,sarifResults:sarif.runs[0].results.length,receiptWritten:true}));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
