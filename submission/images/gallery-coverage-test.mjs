import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inflateSync} from 'node:zlib';
import {join} from 'node:path';

function decodePng(buffer){
 assert.equal(buffer.toString('hex',0,8),'89504e470d0a1a0a','PNG signature');
 let width,height,depth,type,interlace;const chunks=[];
 for(let p=8;p<buffer.length;){const n=buffer.readUInt32BE(p),kind=buffer.toString('ascii',p+4,p+8),data=buffer.subarray(p+8,p+8+n);p+=12+n;
  if(kind==='IHDR'){width=data.readUInt32BE(0);height=data.readUInt32BE(4);depth=data[8];type=data[9];interlace=data[12]}
  if(kind==='IDAT')chunks.push(data);if(kind==='IEND')break;
 }
 assert.equal(depth,8);assert.ok(type===2||type===6,'RGB or RGBA image');assert.equal(interlace,0);
 const channels=type===6?4:3,stride=width*channels,raw=inflateSync(Buffer.concat(chunks)),rows=[];let offset=0,prior=new Uint8Array(stride);
 for(let y=0;y<height;y++){const filter=raw[offset++],row=raw.subarray(offset,offset+stride);offset+=stride;const out=new Uint8Array(stride);
  for(let x=0;x<stride;x++){const a=x>=channels?out[x-channels]:0,b=prior[x]??0,c=x>=channels?(prior[x-channels]??0):0;
   let v=row[x];if(filter===1)v+=a;else if(filter===2)v+=b;else if(filter===3)v+=Math.floor((a+b)/2);else if(filter===4){const q=a+b-c,pa=Math.abs(q-a),pb=Math.abs(q-b),pc=Math.abs(q-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c}else assert.equal(filter,0);
   out[x]=v&255;
  }rows.push(out);prior=out;
 }
 return {width,height,channels,rows};
}
function bbox(img){const bg=[img.rows[0][0],img.rows[0][1],img.rows[0][2]];let minX=img.width,minY=img.height,maxX=-1,maxY=-1;
 for(let y=0;y<img.height;y++)for(let x=0;x<img.width;x++){const i=x*img.channels,r=img.rows[y];if(Math.abs(r[i]-bg[0])+Math.abs(r[i+1]-bg[1])+Math.abs(r[i+2]-bg[2])>28){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}}
 return {minX,minY,maxX,maxY};
}
function textDensity(img){const x0=Math.floor(img.width*.15),x1=Math.ceil(img.width*.85),y0=Math.floor(img.height*.15),y1=Math.ceil(img.height*.85);let pixels=0,lines=0,last=-10;
 for(let y=y0;y<y1;y++){const row=img.rows[y];let runs=0,on=false;for(let x=x0;x<x1;x++){const i=x*img.channels,dark=row[i]<145&&row[i+1]<145&&row[i+2]<145;if(dark){pixels++;if(!on)runs++;}on=dark;}if(runs>=4){if(y-last>3)lines++;last=y;}}
 return {percent:100*pixels/((x1-x0)*(y1-y0)),lines};
}
const gallery=['gallery-revenue-verdict.png','gallery-agent-gate.png','gallery-evidence-tie.png','gallery-certificate-check.png'];
for(const name of gallery)test(`${name} has a focal content box covering 60% of the frame`,async()=>{
 const img=decodePng(await readFile(join(import.meta.dirname,name))),box=bbox(img),area=(box.maxX-box.minX+1)*(box.maxY-box.minY+1),density=textDensity(img);
 assert.equal(img.width,1500);assert.equal(img.height,1000);assert.ok(area/(img.width*img.height)>=0.60,`${name} content box is ${(100*area/(img.width*img.height)).toFixed(1)}%`);
 assert.ok(density.percent>=3&&density.lines>=6,`${name} text density ${density.percent.toFixed(2)}%, ${density.lines} lines`);
});
test('thumbnail-3x2.png is a text-filled verdict at 1200x800',async()=>{const img=decodePng(await readFile(join(import.meta.dirname,'thumbnail-3x2.png'))),density=textDensity(img);assert.equal(img.width,1200);assert.equal(img.height,800);assert.ok(density.percent>=3&&density.lines>=6,`text density ${density.percent.toFixed(2)}%, ${density.lines} lines`);});
