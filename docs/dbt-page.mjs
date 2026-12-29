const $=id=>document.getElementById(id);
let report=null,worker=null,timer=null;
function stop(){if(worker)worker.terminate();worker=null;clearTimeout(timer);$('review').disabled=false;$('example').disabled=false;}
function show(r){
 report=r;$('export').disabled=false;
 $('status').textContent=r.failingTests+' failing / '+r.testResults+' reported tests · '+r.state+' · '+r.scope+
  (r.warnedTests?' · '+r.warnedTests+' warnings from dbt':'')+
  (r.warnings.length?' · '+r.warnings.length+' warnings':'');
 if(r.tests.length){const h=document.createElement('h3');h.textContent='Failed tests';$('leads').append(h);}
 for(const test of r.tests){
  const card=document.createElement('article');card.className='result';
  const title=document.createElement('h3');title.textContent=test.id;card.append(title);
  const p=document.createElement('p');p.textContent=test.status+
   (test.failures===null?'':' · '+test.failures+' reported failures')+' · '+test.nextCheck;card.append(p);
  $('leads').append(card);
 }
 if(r.ranking.length){const h=document.createElement('h3');h.textContent='Upstream leads';$('leads').append(h);}
 for(const lead of r.ranking){
  const card=document.createElement('article');card.className='result';
  const title=document.createElement('h3');title.textContent=lead.node;card.append(title);
  const summary=document.createElement('p');summary.textContent=lead.kind+' · '+lead.evidence.length+
   ' supporting test paths · relevance '+lead.score.toFixed(2);card.append(summary);
  const detail=document.createElement('pre');detail.textContent=lead.evidence.map(e=>e.path.join('\n  → ')).join('\n\n');
  card.append(detail);$('leads').append(card);
 }
 if(r.warnings.length){const p=document.createElement('pre');p.textContent=r.warnings.join('\n');$('leads').append(p);}
}
async function run(example){
 stop();report=null;$('export').disabled=true;$('leads').replaceChildren();
 $('review').disabled=true;$('example').disabled=true;$('status').textContent='Reading local artifacts…';
 try{
  let manifest,results;
  if(example){
   const response=await fetch('./dbt-example.json');if(!response.ok)throw Error('Example unavailable');
   ({manifest,results}=await response.json());manifest=JSON.stringify(manifest);results=JSON.stringify(results);
  }else{
   const m=$('manifest').files[0],r=$('results').files[0];
   if(!m||!r)throw Error('Choose both files');
   if(m.size>25*1024*1024||r.size>10*1024*1024)throw Error('Artifact size limit exceeded');
   [manifest,results]=await Promise.all([m.text(),r.text()]);
  }
  worker=new Worker('./dbt-worker.js',{type:'module'});
  timer=setTimeout(()=>{stop();$('status').textContent='Review timed out. No result established.';},15000);
  worker.onmessage=({data})=>{stop();if(data.ok)show(data.report);else $('status').textContent='Rejected · '+data.error;};
  worker.onerror=()=>{stop();$('status').textContent='Review failed.';};
  worker.postMessage({manifest,results});
 }catch(e){stop();$('status').textContent=e.message;}
}
$('review').addEventListener('click',()=>run(false));$('example').addEventListener('click',()=>run(true));
$('export').addEventListener('click',()=>{
 if(!report)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='countertrace-dbt-report.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
