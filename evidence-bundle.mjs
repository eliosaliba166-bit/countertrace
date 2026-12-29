import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {createApproval} from './approval.mjs';
import {runRelationalContract} from './relational-contract.mjs';

const crcTable=(()=>{const table=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0;}return table;})();
function crc32(buffer){let c=0xffffffff;for(const byte of buffer)c=crcTable[(c^byte)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function makeZip(files){
 const local=[],central=[];let offset=0;
 for(const [name,content] of Object.entries(files)){const filename=Buffer.from(name.replaceAll('\\','/'),'utf8'),data=Buffer.isBuffer(content)?content:Buffer.from(String(content),'utf8'),crc=crc32(data);
  const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50);head.writeUInt16LE(20,4);head.writeUInt16LE(0,6);head.writeUInt16LE(0,8);head.writeUInt16LE(0,10);head.writeUInt16LE(33,12);head.writeUInt32LE(crc,14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(data.length,22);head.writeUInt16LE(filename.length,26);head.writeUInt16LE(0,28);local.push(head,filename,data);
  const directory=Buffer.alloc(46);directory.writeUInt32LE(0x02014b50);directory.writeUInt16LE(20,4);directory.writeUInt16LE(20,6);directory.writeUInt16LE(0,8);directory.writeUInt16LE(0,10);directory.writeUInt16LE(0,12);directory.writeUInt16LE(33,14);directory.writeUInt32LE(crc,16);directory.writeUInt32LE(data.length,20);directory.writeUInt32LE(data.length,24);directory.writeUInt16LE(filename.length,28);directory.writeUInt16LE(0,30);directory.writeUInt16LE(0,32);directory.writeUInt16LE(0,34);directory.writeUInt16LE(0,36);directory.writeUInt32LE(0,38);directory.writeUInt32LE(offset,42);central.push(directory,filename);offset+=head.length+filename.length+data.length;
 }
 const centralSize=central.reduce((n,b)=>n+b.length,0),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(0,4);end.writeUInt16LE(0,6);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(centralSize,12);end.writeUInt32LE(offset,16);end.writeUInt16LE(0,20);return Buffer.concat([...local,...central,end]);
}
export function buildEvidenceBundle({oldSql,newSql,contract,fixtures,policy,outfile}){
 if(typeof oldSql!=='string'||typeof newSql!=='string'||typeof outfile!=='string')throw Error('Both SQL versions and an output path are required');
 const result=runRelationalContract({sql:newSql,contract,fixtures}),approval=createApproval({sql:newSql,contract,policy,engineVersion:'node:sqlite'}),certificate=result.receipt;
 const replay=`import fs from 'node:fs';\nimport {runRelationalContract} from './relational-contract.mjs';\nconst contract=JSON.parse(fs.readFileSync('./contract.json','utf8'));\nconst fixtures=JSON.parse(fs.readFileSync('./fixtures.json','utf8'));\nconst sql=fs.readFileSync('./new.sql','utf8');\nconst expected=JSON.parse(fs.readFileSync('./certificate.json','utf8'));\nconst replay=runRelationalContract({sql,contract,fixtures});\nif(replay.verdict!==expected.verdict||replay.receipt.hash!==expected.hash)throw Error('Replay verdict or certificate hash differs');\nconsole.log(JSON.stringify({verdict:replay.verdict,hash:replay.receipt.hash}));\n`;
 const files={'old.sql':oldSql,'new.sql':newSql,'contract.json':JSON.stringify(contract,null,2)+'\n','fixtures.json':JSON.stringify(fixtures,null,2)+'\n','policy.json':JSON.stringify(policy,null,2)+'\n','approval.json':JSON.stringify(approval,null,2)+'\n','receipt.json':JSON.stringify(certificate,null,2)+'\n','certificate.json':JSON.stringify(certificate,null,2)+'\n','relational-contract.mjs':fs.readFileSync(new URL('./relational-contract.mjs',import.meta.url)),'replay.mjs':replay,'REPLAY.md':`# Investigation replay\n\nThis bundle uses Node's built-in SQLite module and no network access. From this folder, run:\n\n\`\`\`sh\nnode replay.mjs\n\`\`\`\n\nExpected verdict: \`${result.verdict}\`. Expected certificate hash: \`${certificate.hash}\`.\n`};
 fs.mkdirSync(path.dirname(path.resolve(outfile)),{recursive:true});fs.writeFileSync(outfile,makeZip(files));return {outfile:path.resolve(outfile),verdict:result.verdict,hash:certificate.hash,files:Object.keys(files)};
}
