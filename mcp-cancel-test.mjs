import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const call=(id,token)=>({jsonrpc:'2.0',id,method:'tools/call',params:{name:'verify_sql_transform',arguments:{sql:'a',contract:{columns:['a'],min:0,max:1,expected:'a'}},_meta:{progressToken:token}}});
function run(messages){const input=messages.map(x=>JSON.stringify(x)).join('\n')+'\n',child=spawnSync(process.execPath,['mcp-server.mjs'],{encoding:'utf8',input,timeout:30000});assert.equal(child.status,0,child.stderr);return child.stdout.trim().split(/\r?\n/).filter(Boolean).map(JSON.parse);}
test('MCP reports progress and supports cancellation of a running worker request',()=>{
 const completed=run([call(21,'progress-21')]),reply=completed.find(x=>x.id===21),progress=completed.filter(x=>x.method==='notifications/progress');
 assert.equal(reply.result.structuredContent.verdict,'VERIFIED_WITHIN_BOUNDS');assert.ok(progress.length>=3);assert.equal(progress[0].params.progressToken,'progress-21');assert.equal(progress.at(-1).params.progress,1);
 const cancelled=run([call(22,'progress-22'),{jsonrpc:'2.0',method:'notifications/cancelled',params:{requestId:22,reason:'caller cancelled'}}]);
 assert.equal(cancelled.find(x=>x.id===22).error.code,-32800);assert.ok(cancelled.some(x=>x.method==='notifications/progress'&&x.params.progress===0));
});
