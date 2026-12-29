import {examples,witnessSql} from './engine.mjs';
const $=id=>document.getElementById(id);
$('sql').value=examples.square;
$('example').addEventListener('change',()=>{$('sql').value=examples[$('example').value];});
let worker=null,timer=null;
function stop(){
 if(worker)worker.terminate();worker=null;clearTimeout(timer);
 $('run').disabled=false;$('cancel').disabled=true;
}
function card(title,result){
 const section=document.createElement('article');section.className='result '+result.state;
 const h=document.createElement('h3');h.textContent=title;section.append(h);
 const p=document.createElement('p');p.textContent=result.state==='violation'?'Contract violation found':'No sampled violation';section.append(p);
 const pre=document.createElement('pre');pre.textContent=result.observations.map(o=>
  'a='+o.a+' d='+o.d+' | actual '+o.actual+' | expected '+o.expected).join('\n');section.append(pre);
 return section;
}
$('cancel').addEventListener('click',()=>{stop();$('message').textContent='Audit cancelled.';});
let reproduction=null;
$('export').addEventListener('click',()=>{
 if(!reproduction)return;
 const url=URL.createObjectURL(new Blob([reproduction],{type:'application/sql'}));
 const link=document.createElement('a');link.href=url;link.download='countertrace-witness.sql';
 document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
$('run').addEventListener('click',()=>{
 stop();$('results').replaceChildren();$('message').textContent='Running local WebAssembly…';
 reproduction=null;$('export').disabled=true;
 const source=$('sql').value;
 $('run').disabled=true;$('cancel').disabled=false;
 try{worker=new Worker('./worker.js');}catch{stop();$('message').textContent='Worker unavailable.';return;}
 timer=setTimeout(()=>{stop();$('message').textContent='Audit timed out. No result was established.';},15000);
 worker.onmessage=({data})=>{
  stop();
  if(!data.ok){$('message').textContent='Expression rejected · '+data.error;return;}
  const r=data.result;
  const witness=r.planned.witness??r.literal.witness??r.random.witness??r.boundary.witness;
  if(witness){reproduction=witnessSql(source,witness);$('export').disabled=false;}
  $('message').textContent='Budget '+r.budget+' · '+r.scope;
  $('results').append(card('Targeted probes',r.planned),card('Literal baseline',r.literal),
   card('Random baseline',r.random),card('Boundary baseline',r.boundary));
  const resources=[...performance.getEntriesByType('resource').map(x=>x.name),...(data.resources??[])];
  const origins=[...new Set(resources.map(n=>{try{return new URL(n,location.href).origin;}catch{return 'unknown';}}))];
  $('network').textContent='Observed resource origins\n'+origins.join('\n')+
   '\nCross-origin entries: '+origins.filter(o=>o!==location.origin).length+
   '\nResource timing is a partial browser observation, not a network audit.';
 };
 worker.onerror=()=>{stop();$('message').textContent='Worker failed. No result was established.';};
 worker.postMessage({expression:$('sql').value,budget:Number($('budget').value)});
});
