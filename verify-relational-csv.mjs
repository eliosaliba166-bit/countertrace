import {readFile,stat} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {auditRelationalFiles} from './relational-csv.mjs';
const [packetPath,orders,customers,joined,...extra]=process.argv.slice(2);
try{
 if(!packetPath||!orders||!customers||!joined||extra.length)
  throw Error('Usage: node verify-relational-csv.mjs packet.json orders.csv customers.csv joined.csv');
 const info=await stat(packetPath);if(!info.isFile()||info.size>16*1024*1024)throw Error('Invalid packet file');
 const packet=JSON.parse(await readFile(packetPath,'utf8'));
 const reproduced=await auditRelationalFiles({orders,customers,joined});
 assert.deepEqual(packet,reproduced);
 console.log(JSON.stringify({verified:true,scope:'Packet reproduced from supplied files. Hashes do not authenticate their origin.'}));
}catch(error){console.error('Verification failed: '+error.message);process.exitCode=2;}
