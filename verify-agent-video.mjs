import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const hash=b=>createHash('sha256').update(b).digest('hex');
const read=n=>readFile(new URL(n,import.meta.url));
const e=JSON.parse(await read('AGENT-VIDEO-EVIDENCE.json'));
if(e.video!=='AGENT-TRACE-WALKTHROUGH.mp4'||hash(await read(e.video))!==e.sha256)throw Error('Video mismatch');
for(const [name,expected] of Object.entries(e.sourceHashes)){
 if(!['build-agent-video.mjs','INCREMENTAL-AGENT-EVIDENCE.json','agent-demo-server.mjs','incremental-agent.mjs',
  'surrogate-key-audit.mjs','example-surrogate-keys.json'].includes(name)||
  hash(await read(name))!==expected)throw Error('Source mismatch: '+name);
}
if(e.duration<34||!e.streams.some(s=>s.width===1280&&s.height===720))throw Error('Invalid recorded metadata');
console.log('Verified agent video and source hashes');
