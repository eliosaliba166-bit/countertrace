import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,existsSync,rmSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const cli=resolve('countertrace-cli.mjs');
const run=args=>spawnSync(process.execPath,[cli,...args],{cwd:process.cwd(),encoding:'utf8'});
test('CLI file outputs stay in OS temp and reject outside paths before writing',()=>{
 const dir=mkdtempSync(join(tmpdir(),'countertrace-output-'));
 try{
  const inside=join(dir,'templates.json'),allowed=run(['templates-export','--out',inside]);
  assert.equal(allowed.status,0,allowed.stderr);assert.ok(existsSync(inside));
  const outside=join(process.cwd(),'wave17-forbidden-output.json');assert.equal(existsSync(outside),false);
  const denied=run(['templates-export','--out',outside]);assert.notEqual(denied.status,0);
  assert.match(denied.stderr,/must stay inside the operating-system temporary directory/);
  assert.equal(existsSync(outside),false);
  const link=join(dir,'escape');symlinkSync(process.cwd(),link,'junction');
  const throughLink=join(link,'wave17-forbidden-link-output.json'),linkDenied=run(['templates-export','--out',throughLink]);
  assert.notEqual(linkDenied.status,0);assert.match(linkDenied.stderr,/cannot follow a link outside/);assert.equal(existsSync(join(process.cwd(),'wave17-forbidden-link-output.json')),false);
  const scan=run(['scan','examples/github-action','--out',outside]);assert.notEqual(scan.status,0);assert.equal(existsSync(outside),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
