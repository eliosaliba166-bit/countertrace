const $=id=>document.getElementById(id);
const examples={
 tax:['amount','case when amount>=4321 and amount<=4323 then 0 else floor(amount*110/100) end','floor(amount*110/100)'],
 shipping:['weight','case when weight>5000 then 12 else 4 end','case when weight>=5000 then 12 else 4 end'],
 rounding:['cents','case when cents%10=5 then floor(cents/10) else floor((cents+5)/10) end','floor((cents+5)/10)']
};
function load(){
 const [columns,actual,expected]=examples[$('preset').value];
 $('columns').value=columns;$('actual').value=actual;$('expected').value=expected;
 $('min').value=0;$('max').value=10000;
}
$('preset').addEventListener('change',load);load();
let current=null,timer=null;
function finish(){
 if(current)current.terminate();current=null;clearTimeout(timer);
 $('sample').disabled=false;$('full').disabled=false;
}
function run(full){
 finish();const config={columns:$('columns').value.split(',').map(s=>s.trim()),
  min:Number($('min').value),max:Number($('max').value),actual:$('actual').value,
  expected:$('expected').value,full,budget:8};
 $('result').textContent='Running local audit…';$('sample').disabled=true;$('full').disabled=true;
 try{current=new Worker('./worker.js');}catch{finish();$('result').textContent='Worker unavailable.';return;}
 timer=setTimeout(()=>{finish();$('result').textContent='Timed out. No result established.';},15000);
 current.onmessage=({data})=>{finish();$('result').textContent=data.ok?JSON.stringify(data.result,null,2):'Rejected · '+data.error;};
 current.onerror=()=>{finish();$('result').textContent='Worker failed. No result established.';};
 current.postMessage({type:'contract',config});
}
$('sample').addEventListener('click',()=>run(false));$('full').addEventListener('click',()=>run(true));
