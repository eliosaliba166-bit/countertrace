import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const read=n=>readFile(new URL('./'+n,import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(await read('INVESTIGATION-VIDEO-EVIDENCE.json'));
const sources=['INVESTIGATION-VISUAL.json','investigate-initial-1440.png','investigate-followup-1440.png',
 'investigation-workspace.mjs','incremental-review.mjs','JAFFLE-ACTIVE-STUDY.json','build-investigation-video.mjs'];
assert.deepEqual(Object.keys(report.sourceHashes).sort(),sources.sort());
for(const name of sources)assert.equal(hash(await read(name)),report.sourceHashes[name],name+' changed');
assert.equal(report.video,'INVESTIGATION-WALKTHROUGH.mp4');
assert.equal(hash(await read(report.video)),report.videoSha256);
assert.equal(report.duration,30);assert.equal(report.scenes.length,5);
assert.ok(report.streams.some(s=>s.codec_name==='h264'&&s.width===1280&&s.height===720));
if(process.argv[2]){
 const {stdout}=await promisify(execFile)(process.argv[2],['-v','error','-show_entries',
  'format=duration:stream=codec_name,width,height','-of','json',fileURLToPath(new URL('./'+report.video,import.meta.url))]);
 const media=JSON.parse(stdout);
 assert.equal(Number(media.format.duration),report.duration);assert.deepEqual(media.streams,report.streams);
}
console.log('Verified investigation video hash, sources and recorded media metadata');
