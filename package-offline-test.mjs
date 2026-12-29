import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('packed CLI installs offline and runs a guided check plus MCP handshake',()=>{
 const dir=mkdtempSync(join(tmpdir(),'countertrace-pack-'));
 try{
  const cache=join(dir,'npm-cache'),pack=join(dir,'pack'),install=join(dir,'clean');
  mkdirSync(pack);
  const env={...process.env,npm_config_cache:cache};
  const packed=spawnSync('npm.cmd',['pack','--pack-destination',pack],{encoding:'utf8',env,shell:true});
  assert.equal(packed.status,0,packed.stderr);
  const tarball=join(pack,'countertrace-1.0.0.tgz');
  const installed=spawnSync('npm.cmd',['install','--offline','--prefix',install,'--no-audit','--no-fund',tarball],{encoding:'utf8',env,shell:true});
  assert.equal(installed.status,0,installed.stderr);
  const sql=join(dir,'query.sql');writeFileSync(sql,'a');
  const contract=join(dir,'contract.json');writeFileSync(contract,JSON.stringify({columns:['a'],min:0,max:10,expected:'a'}));
  const checked=spawnSync('npm.cmd',['exec','--offline','--prefix',install,'--','countertrace','check','--sql',sql,'--contract',contract,'--budget','4','--json'],{encoding:'utf8',env,shell:true});
  assert.equal(checked.status,0,checked.stderr);assert.match(checked.stdout,/VERIFIED_WITHIN_BOUNDS/);
  const npx=spawnSync('npm.cmd',['exec','--offline','--package',tarball,'--','countertrace','check','--sql',sql,'--contract',contract,'--budget','4','--json'],{encoding:'utf8',env,shell:true,cwd:dir});
  assert.equal(npx.status,0,npx.stderr);assert.match(npx.stdout,/VERIFIED_WITHIN_BOUNDS/);
  const server=spawnSync(process.execPath,[join(install,'node_modules','countertrace','mcp-server.mjs')],{encoding:'utf8',input:'{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05"}}\n{"jsonrpc":"2.0","id":2,"method":"tools/list"}\n{"jsonrpc":"2.0","id":3,"method":"resources/read","params":{"uri":"countertrace://corpus"}}\n',env});
  assert.equal(server.status,0,server.stderr);assert.match(server.stdout,/"serverInfo"/);assert.match(server.stdout,/"verify_sql_transform"/);assert.match(server.stdout,/"contents"/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
