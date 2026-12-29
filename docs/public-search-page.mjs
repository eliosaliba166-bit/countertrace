import {searchCases} from './public-search-engine.mjs';
const $=id=>document.getElementById(id);
for(const c of searchCases){const o=document.createElement('option');o.value=c.id;o.textContent=c.id;$('case').append(o);}
function describe(){
 const c=searchCases.find(x=>x.id===$('case').value);
 $('description').textContent=c.description;
 const link=document.createElement('a');link.href='https://github.com/fivetran/'+c.repo+'/pull/'+c.pr;
 link.textContent='Upstream PR #'+c.pr;link.rel='noreferrer';$('source').replaceChildren(link);
}
$('case').addEventListener('change',describe);describe();
$('run').addEventListener('click',()=>{
 const w=new Worker('./worker.js');$('run').disabled=true;$('result').textContent='Searching locally…';
 const finish=()=>{clearTimeout(timer);w.terminate();$('run').disabled=false;};
 const timer=setTimeout(()=>{finish();$('result').textContent='Timed out. No result established.';},15000);
 w.onmessage=({data})=>{finish();$('result').textContent=data.ok?JSON.stringify(data.result,null,2):'Rejected · '+data.error;};
 w.onerror=()=>{finish();$('result').textContent='Worker failed.';};
 w.postMessage({type:'public-search',id:$('case').value,seed:1});
});
