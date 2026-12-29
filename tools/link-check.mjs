#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
const root=path.resolve(process.argv[2]??'.');
async function walk(dir){const out=[];for(const e of await fs.readdir(dir,{withFileTypes:true})){if(e.isDirectory()&&['.git','external-sources','node_modules'].includes(e.name))continue;const p=path.join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else if(/\.md$/i.test(e.name))out.push(p);}return out;}
const errors=[];
for(const file of await walk(root)){const source=await fs.readFile(file,'utf8');for(const m of source.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)){let href=m[1].trim().replace(/^<|>$/g,'');if(!href||/^(?:https?:|mailto:|#)/i.test(href))continue;href=href.split('#')[0].split('?')[0];if(!href)continue;let target;try{target=decodeURIComponent(href)}catch{errors.push(`${path.relative(root,file)}: malformed URL ${href}`);continue;}if(!await fs.stat(path.resolve(path.dirname(file),target)).then(()=>true,()=>false))errors.push(`${path.relative(root,file)}: missing ${target}`);}}
if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}else console.log(`Local Markdown links passed (${(await walk(root)).length} files).`);
