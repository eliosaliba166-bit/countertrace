import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
const args=process.argv.slice(2);
if(args[0]==='--worker'){
 const [modulePath,wheel]=args.slice(1);
 const {loadPyodide}=await import(pathToFileURL(resolve(modulePath)).href);
 const py=await loadPyodide({indexURL:dirname(resolve(modulePath))+'/'});
 py.FS.writeFile('/tmp/sqlglot.whl',readFileSync(wheel));
 const result=py.runPython("import sys; sys.path.insert(0, '/tmp/sqlglot.whl')\nimport sqlglot\nstr(sqlglot.parse_one('a + d'))");
 console.log(JSON.stringify({success:true,parsed:result,version:py.runPython('sqlglot.__version__')}));
}else{
 const [modulePath,wheel]=args;
 let report;
 if(!modulePath||!wheel||!existsSync(modulePath)||!existsSync(wheel)){
  report={success:false,reason:'A local Pyodide runtime and SQLGlot wheel were not supplied.',
   scope:'Availability check only. Browser SQLGlot execution remains unverified.'};
 }else{
  const p=spawnSync(process.execPath,[fileURLToPath(import.meta.url),'--worker',modulePath,wheel],
   {encoding:'utf8',timeout:120000,windowsHide:true,maxBuffer:1024*1024});
  try{if(p.status!==0)throw Error();report=JSON.parse(p.stdout.trim().split('\n').at(-1));}
  catch{report={success:false,reason:p.error?.code||'Local runtime failed',scope:'120-second timebox.'};}
 }
 console.log(JSON.stringify(report,null,2));
 if(args.includes('--record'))writeFileSync(new URL('PYODIDE-SPIKE.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 if(!report.success)process.exitCode=2;
}
