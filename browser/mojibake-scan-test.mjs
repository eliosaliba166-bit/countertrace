import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=new URL('../',import.meta.url);
const textExt=/\.(?:html|mjs|js|json|md|txt|css|yml|yaml|toml)$/i;
const bad=[String.fromCodePoint(195,8218),String.fromCodePoint(195,131),String.fromCodePoint(195,162,195,162,194,172),String.fromCodePoint(226,8364,161),String.fromCodePoint(198,402),String.fromCodePoint(194,162)];
async function walk(dir,out=[]){for(const ent of await readdir(dir,{withFileTypes:true})){const file=join(dir,ent.name);if(ent.isDirectory()){if(!['node_modules','.git','claude-brief'].includes(ent.name))await walk(file,out)}else if(textExt.test(file))out.push(file)}return out}

test('site, docs, README, submission and export text contain no mojibake sequences',async()=>{
 const base=fileURLToPath(new URL('../',import.meta.url)),files=await walk(base),failures=[];for(const file of files){const text=await readFile(file,'utf8');for(const token of bad)if(text.includes(token))failures.push(`${relative(base,file)}: ${JSON.stringify(token)}`);if(file.endsWith('.html')&&!/<head[^>]*>\s*<meta\s+charset=["']utf-8["']/i.test(text))failures.push(`${relative(base,file)}: UTF-8 charset is not first in head`)}
 assert.deepEqual(failures,[],failures.join('\n'));
});
