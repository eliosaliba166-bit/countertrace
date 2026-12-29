import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('./',import.meta.url));
const output=process.argv[2];if(!output)throw Error('Pass a new output directory');
const dir=resolve(output);await mkdir(dir);await mkdir(join(dir,'pages'));await mkdir(join(dir,'showcase-frames'));
const child=spawn(process.execPath,[join(root,'showcase-server.mjs')],{
 env:{PORT:'0'},stdio:['ignore','pipe','pipe'],windowsHide:true});
const hash=b=>createHash('sha256').update(b).digest('hex');
try{
 const [chunk]=await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('Server exited');}),
  new Promise((_,reject)=>{const t=setTimeout(()=>reject(Error('Startup timeout')),10000);t.unref();})]);
 const port=Number(String(chunk).match(/port (\d+)/)?.[1]);assert.ok(port);
 const responses={};
 for(const scenario of ['scale','conditional','downstream','healthy']){
  const path='/incident-story?scenario='+scenario;
  const res=await fetch('http://127.0.0.1:'+port+path);assert.equal(res.status,200);
  responses[path]=await res.json();
 }
 assert.equal(responses['/incident-story?scenario=scale'].rollback.restored,true);
 assert.equal(responses['/incident-story?scenario=conditional'].state,'abstain');
 assert.equal(responses['/incident-story?scenario=downstream'].state,'abstain');
 assert.equal(responses['/incident-story?scenario=healthy'].state,'complete');
 const scale=responses['/incident-story?scenario=scale'];
 const scenes=[
  {caption:'Countertrace · Local SQL incident review'},
  {scenario:'scale',target:'#result',caption:'Detect · '+scale.before.totalViolations+' of '+scale.before.orders+' orders violate the monetary contract.'},
  {scenario:'scale',target:'#evidence',details:true,caption:'Inspect · Compare candidate divisors and held-out evidence.'},
  {scenario:'scale',target:'#flow',caption:'Replay · The isolated correction passes and the original state is restored.'},
  {scenario:'conditional',target:'#result',caption:'Guardrail · Unsupported conditional SQL triggers abstention.'},
  {scenario:'downstream',target:'#result',caption:'Boundary · A downstream error requires manual review.'},
  {scenario:'healthy',target:'#result',caption:'Control · Matching sampled contracts require no correction.'}
 ];
 const html=await readFile(join(root,'showcase.html'),'utf8');
 const safe=JSON.stringify(responses).replaceAll('<','\\u003c');
 for(const [i,scene] of scenes.entries()){
  const script=`<script>(async()=>{
   const recorded=${safe},scene=${JSON.stringify(scene)};
   window.fetch=async path=>{if(!Object.hasOwn(recorded,path))throw Error('Unrecorded route');return {ok:true,json:async()=>recorded[path]};};
   if(scene.scenario){
    document.getElementById('scenario').value=scene.scenario;await document.getElementById('run').onclick();
    if(scene.details)document.getElementById('evidence').open=true;
    document.body.classList.add('recording-focus');
    const style=document.createElement('style');style.textContent=
     '.recording-focus main > :not(#result):not(#status){display:none!important}'+
     '.recording-focus footer{display:none!important}';
    document.head.append(style);
    if(scene.target==='#flow')document.getElementById('flow').lastElementChild?.style.setProperty('border-color','#67d9c0');
   }
   const caption=document.createElement('div');caption.textContent=scene.caption;
   Object.assign(caption.style,{position:'fixed',bottom:'18px',left:'50%',transform:'translateX(-50%)',
    zIndex:'9999',background:'#102522',color:'#eafbf6',border:'1px solid #67d9c0',borderRadius:'12px',
    padding:'12px 20px',font:'600 18px system-ui',boxShadow:'0 6px 24px #0008',maxWidth:'85%',pointerEvents:'none'});
   document.body.append(caption);
   document.documentElement.dataset.frameReady='yes';
  })();</script>`;
  await writeFile(join(dir,'pages','frame-'+String(i+1).padStart(2,'0')+'.html'),html.replace('</body>',script+'</body>'),{flag:'wx'});
 }
 await writeFile(join(dir,'SHOWCASE-WALKTHROUGH-RESPONSES.json'),JSON.stringify(responses,null,2)+'\n',{flag:'wx'});
 await writeFile(join(dir,'SHOWCASE-WALKTHROUGH-CAPTURE.json'),JSON.stringify({
  scope:'Actual loopback HTTP responses captured from the local showcase. Browser frames replay these responses through current page handlers with a recording-only focused layout.',
  sourceSha256:hash(html),responseSha256:hash(JSON.stringify(responses)),scenes},null,2)+'\n',{flag:'wx'});
}finally{if(child.exitCode===null&&child.signalCode===null)child.kill();}
