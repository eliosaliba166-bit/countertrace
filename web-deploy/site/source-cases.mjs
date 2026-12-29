import {sourceCases} from './source-fixture-engine.mjs';
const $=id=>document.getElementById(id);
for(const c of sourceCases){const o=document.createElement('option');o.value=c.id;o.textContent=c.id;$('case').append(o);}
function source(){
 const c=sourceCases.find(x=>x.id===$('case').value);
 const link=document.createElement('a');link.href='https://github.com/fivetran/dbt_stripe/pull/'+c.pr;
 link.textContent='Fivetran PR #'+c.pr+' · '+c.path;link.rel='noreferrer';$('source').replaceChildren(link);
}
$('case').addEventListener('change',source);source();
$('run').addEventListener('click',()=>{
 $('run').disabled=true;$('status').textContent='Running local fixture…';
 const w=new Worker('./worker.js'),timer=setTimeout(()=>{w.terminate();$('run').disabled=false;$('status').textContent='Timed out.';},15000);
 const finish=()=>{clearTimeout(timer);w.terminate();$('run').disabled=false;};
 w.onmessage=({data})=>{
  finish();if(!data.ok){$('status').textContent='Fixture failed.';return;}
  $('before').textContent=JSON.stringify(data.result.before,null,2);
  $('after').textContent=JSON.stringify(data.result.after,null,2);
  $('status').textContent='Fixture executed · expected '+JSON.stringify(data.result.expected);
 };
 w.onerror=()=>{finish();$('status').textContent='Worker failed.';};
 w.postMessage({type:'source-case',id:$('case').value});
});
