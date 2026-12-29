import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const root='docs/walkthrough';
const frames=[['01-click-first.png',1500,1000],['02-unsupported-sql.png',1500,1000],['03-evidence-limits.png',1500,1000],['04-receipt-tamper.png',1500,1000],['05-mobile-375x812.png',375,812]];
test('five clean-profile hostile-judge walkthrough screenshots exist at the asserted viewports',async()=>{
 for(const [name,width,height] of frames){const png=await readFile(join(root,name));assert.equal(png.toString('hex',0,8),'89504e470d0a1a0a',name);assert.equal(png.readUInt32BE(16),width,name+' width');assert.equal(png.readUInt32BE(20),height,name+' height');}
});
