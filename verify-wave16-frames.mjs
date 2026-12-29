import fs from 'node:fs/promises';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import assert from 'node:assert/strict';

const dir = path.resolve('submission/video/frames');
const expected = ['guided-incident','agent-gate','change-intent-block','risk-map','certificate-check','certificate-tamper','tie-table','abstention','blocked-change','evidence-cards-recorded-session','overfit-repair-rejected','approval-revoked-bad-data','evidence-details','tie-stated-plainly'];
function paeth(a,b,c){const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;}
function inspectPng(data){
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');let width,height,depth,color,interlace;const idat=[];
  for(let i=8;i<data.length;){const n=data.readUInt32BE(i),type=data.toString('ascii',i+4,i+8),body=data.subarray(i+8,i+8+n);if(type==='IHDR'){width=body.readUInt32BE(0);height=body.readUInt32BE(4);depth=body[8];color=body[9];interlace=body[12];}if(type==='IDAT')idat.push(body);i+=12+n;if(type==='IEND')break;}
  assert.equal(width,1920);assert.equal(height,1080);assert.equal(depth,8);assert.equal(interlace,0);const bpp=({0:1,2:3,4:2,6:4})[color];assert.ok(bpp,'unsupported PNG color type');const raw=inflateSync(Buffer.concat(idat)),stride=width*bpp;assert.equal(raw.length,height*(stride+1));let prior=Buffer.alloc(stride),sum=0,sum2=0,n=0,min=255,max=0;
  for(let y=0;y<height;y++){const off=y*(stride+1),filter=raw[off],row=Buffer.from(raw.subarray(off+1,off+1+stride));for(let x=0;x<stride;x++){const left=x>=bpp?row[x-bpp]:0,up=prior[x],ul=x>=bpp?prior[x-bpp]:0;row[x]=(row[x]+(filter===0?0:filter===1?left:filter===2?up:filter===3?Math.floor((left+up)/2):filter===4?paeth(left,up,ul):(()=>{throw Error('invalid PNG filter')})()))&255;}for(let x=0;x<stride;x+=Math.max(bpp,100)){const v=row[x];sum+=v;sum2+=v*v;n++;min=Math.min(min,v);max=Math.max(max,v);}prior=row;}
  const variance=sum2/n-(sum/n)**2;assert.ok(max-min>30,`image appears uniform: range ${max-min}`);assert.ok(variance>100,`image has low visual variance: ${variance}`);return {width,height,min,max,variance:Number(variance.toFixed(1))};
}
const results=[];for(const name of expected){const file=path.join(dir,`${name}.png`);const info=inspectPng(await fs.readFile(file));results.push({name,...info});}
console.log(JSON.stringify({verified:results.length,frames:results},null,2));
