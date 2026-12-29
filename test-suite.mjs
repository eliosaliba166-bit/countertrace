import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url)),skip=new Set(['.git','node_modules','vendor','site','site-before-wave2','_trash','countertrace-repo','countertrace-repo-wave11','countertrace-repo-wave14','countertrace-repo-final']);
const files=fs.readdirSync(root,{recursive:true,withFileTypes:true})
 .filter(x=>x.isFile()&&x.name.endsWith('.mjs')&&!['test-suite.mjs','audit-sql-expression-test.mjs'].includes(x.name)&&/(?:^|[-.])test(?:[-.]|\.mjs$)/i.test(x.name))
 .filter(x=>fs.readFileSync(path.resolve(x.parentPath,x.name),'utf8').includes("node:test"))
 .map(x=>path.resolve(x.parentPath,x.name)).filter(f=>!path.relative(root,f).split(path.sep).some(p=>skip.has(p)))
 .sort();
let failed=0;
for(const file of files){
 const args=[...(file.endsWith('worker-integration-test.mjs')?['--experimental-vm-modules']:[]),'--test',file];
 const result=spawnSync(process.execPath,args,{encoding:'utf8'});
 if(result.status!==0){failed++;console.error(`FAILED ${path.relative(root,file)}\n${result.stdout??''}${result.stderr??''}`);}
}
console.log(`Ran ${files.length} test files; ${failed} failed.`);
process.exitCode=failed?1:0;
