import { renderDbtLite } from './try-sql-engine.mjs';
const $=id=>document.getElementById(id);let model=null,lastResult=null;
const starters={
 expression:'case when a >= 50 then a + 1 else a end',
 ref:"select case when amount > 50 then amount + 1 else amount end as adjusted from {{ ref('orders') }}",
 source:"select case when amount > 100 then amount else 0 end as eligible from {{ source('raw','orders') }}"
};
function serializable(){return {sql:$('sql-input').value,min:Number($('contract-min').value),max:Number($('contract-max').value),expected:$('contract-expected').value,result:lastResult};}
function saveHash(){try{location.hash=encodeURIComponent(JSON.stringify(serializable()));}catch{}}
function setStatus(text,details=''){$('status').textContent=text;$('details').textContent=details;}
const supported='Supported forms: integer arithmetic, FLOOR, CASE, comparisons, AND, OR, NOT, and BETWEEN over one or two bounded integer inputs. Joins, window functions, aggregates, dates, arbitrary Jinja, and general dbt execution are not supported.';
function infer(){
 model=renderDbtLite($('sql-input').value);
 if(!model.ok){$('rendered').textContent=model.error+' '+supported;$('run').disabled=true;setStatus('ABSTAINED: unsupported SQL form.',model.error+' '+supported);location.hash='';return false;}
 $('rendered').textContent=`Rendered SQL:\n${model.rendered}\n\nExtracted expression:\n${model.expression}\n\nRelations: ${model.relations.length?model.relations.map(x=>x.kind==='ref'?`ref(${x.name})`:`source(${x.schema}, ${x.name})`).join(', '):'none'}`;
 $('contract-expected').value=model.contract.expected;$('contract-min').value=model.contract.min;$('contract-max').value=model.contract.max;
 $('run').disabled=false;$('status').textContent='Contract inferred. Review or edit it before running.';saveHash();return true;
}
function loadState(state){
 if(!state||typeof state.sql!=='string')return false;
 $('sql-input').value=state.sql;
 const parsed=renderDbtLite(state.sql);if(!parsed.ok){setStatus('Shared input not supported.',parsed.error);return false;}
 model=parsed;$('rendered').textContent=`Rendered SQL:\n${parsed.rendered}\n\nExtracted expression:\n${parsed.expression}\n\nRelations: ${parsed.relations.length?parsed.relations.map(x=>x.kind==='ref'?`ref(${x.name})`:`source(${x.schema}, ${x.name})`).join(', '):'none'}`;
 $('contract-min').value=Number.isInteger(state.min)?state.min:parsed.contract.min;$('contract-max').value=Number.isInteger(state.max)?state.max:parsed.contract.max;
 $('contract-expected').value=typeof state.expected==='string'?state.expected:parsed.contract.expected;$('run').disabled=false;
 if(state.result){lastResult=state.result;setStatus(state.result.verdict??'Shared result',state.result.summary??'Result summary is encoded in this URL hash.');}
 return true;
}
function loadHash(){if(!location.hash)return;try{loadState(JSON.parse(decodeURIComponent(location.hash.slice(1))));}catch{setStatus('The shared URL hash could not be read.');}}
async function run(){
 if(!model&&!infer())return;
 const min=Number($('contract-min').value),max=Number($('contract-max').value),expected=$('contract-expected').value.trim();
 if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max>10000||min>max||!expected){setStatus('Review the contract: use integer bounds from 0 to 10,000 and a nonempty expected expression.');return;}
 setStatus('Running local bounded probes…');const worker=new Worker('./worker.js');let timer;
 const result=await new Promise(resolve=>{timer=setTimeout(()=>{worker.terminate();resolve({ok:false,error:'Local worker timed out; no result established.'});},12000);worker.onmessage=({data})=>{clearTimeout(timer);worker.terminate();resolve(data);};worker.onerror=()=>{clearTimeout(timer);worker.terminate();resolve({ok:false,error:'Local worker failed; no result established.'});};
  worker.postMessage({type:'contract',config:{columns:model.columns,min,max,actual:model.expression,expected,budget:8}});});
 if(!result.ok){lastResult={verdict:'ABSTAINED',summary:result.error};setStatus('ABSTAINED',result.error);saveHash();return;}
 const audit=result.result,verdict=audit.state==='violation'?'COUNTEREXAMPLE_FOUND':audit.state==='abstained'?'ABSTAINED':'VERIFIED_WITHIN_BOUNDS';
 const summary=`${verdict} · ${audit.observations?.length??0} probes · bounded SQLite WASM check`;
 lastResult={verdict,summary};setStatus(summary,audit.witness?JSON.stringify(audit.witness,null,2):audit.reason??'No counterexample was observed within the probe budget.');saveHash();
}
for(const [id,key] of [['starter-expression','expression'],['starter-ref','ref'],['starter-source','source']])$(id).addEventListener('click',()=>{$('sql-input').value=starters[key];infer();});
$('infer').addEventListener('click',infer);$('run').addEventListener('click',run);
$('share').addEventListener('click',async()=>{saveHash();const url=location.href;try{await navigator.clipboard.writeText(url);$('share-status').textContent='Shareable URL copied.';}catch{$('share-status').textContent=url;}});
window.addEventListener('hashchange',loadHash);loadHash();
