// Candidate synthesis only. SQLite remains the authority for observed outputs.
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000;
const truth=v=>v!==null&&v!==0&&v!==false;
function value(n,a,d){
 if(!n)return null;
 if(n.kind==='number')return n.value;
 if(n.kind==='column')return n.name==='a'?a:d;
 if(n.kind==='unary'){
  const v=value(n.value,a,d);return v===null?null:n.op==='not'?Number(!truth(v)):-v;
 }
 if(n.kind==='floor'){const v=value(n.value,a,d);return v===null?null:Math.floor(v);}
 if(n.kind==='between'){
  const v=value(n.value,a,d),l=value(n.low,a,d),h=value(n.high,a,d);
  return [v,l,h].includes(null)?null:Number(v>=l&&v<=h);
 }
 if(n.kind!=='binary')return null;
 const l=value(n.left,a,d),r=value(n.right,a,d);
 if(l===null||r===null)return null;
 const ops={'+':()=>l+r,'-':()=>l-r,'*':()=>l*r,'/':()=>r?Math.trunc(l/r):null,
  '%':()=>r?l%r:null,'=':()=>Number(l===r),'!=':()=>Number(l!==r),'<>':()=>Number(l!==r),
  '<':()=>Number(l<r),'>':()=>Number(l>r),'<=':()=>Number(l<=r),'>=':()=>Number(l>=r),
  and:()=>Number(truth(l)&&truth(r)),or:()=>Number(truth(l)||truth(r))};
 const v=ops[n.op]?.();return Number.isSafeInteger(v)?v:null;
}
function children(n){
 if(!n||typeof n!=='object')return [];
 return Object.values(n).flatMap(v=>Array.isArray(v)?v.flat(Infinity):[v])
  .filter(v=>v&&typeof v==='object');
}
function linear(n){
 if(n?.kind==='number')return [0,0,n.value];
 if(n?.kind==='column')return n.name==='a'?[1,0,0]:[0,1,0];
 if(n?.kind==='unary'&&n.op==='-'){const f=linear(n.value);return f?.map(x=>-x)??null;}
 if(n?.kind!=='binary'||!['+','-','*'].includes(n.op))return null;
 const l=linear(n.left),r=linear(n.right);if(!l||!r)return null;
 let out;
 if(n.op==='+'||n.op==='-')out=l.map((x,i)=>x+(n.op==='+'?1:-1)*r[i]);
 else if(!l[0]&&!l[1])out=r.map(x=>x*l[2]);
 else if(!r[0]&&!r[1])out=l.map(x=>x*r[2]);
 return out?.every(x=>Number.isSafeInteger(x)&&Math.abs(x)<=1000000)?out:null;
}
export function literalProbes(tree,budget=8){
 const literals=[],seen=new Set();
 function walk(n){
  if(n.kind==='number')for(const x of [n.value,n.value-1,n.value+1])
   if(valid(x)&&!seen.has(x)){seen.add(x);literals.push(x);}
  children(n).forEach(walk);
 }
 walk(tree);
 for(const x of [0,1,5000,9999,10000])if(!seen.has(x)){seen.add(x);literals.push(x);}
 const pairs=[];
 for(const a of literals.slice(0,32))for(const d of literals.slice(0,32))pairs.push([a,d]);
 return pairs.sort((x,y)=>Number(Math.floor(y[0]*(10000-y[1])/10000)>0)-
  Number(Math.floor(x[0]*(10000-x[1])/10000)>0)).slice(0,budget);
}
export function randomProbes(budget=8,initialSeed=0x2f6e2b1){
 let seed=initialSeed>>>0||1;
 const next=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)%10001;};
 const pairs=new Map();
 while(pairs.size<budget){const a=next(),d=next();pairs.set(a+','+d,[a,d]);}
 return [...pairs.values()];
}
export function planProbes(tree,budget=8){
 if(![4,8,16].includes(budget))throw Error('Invalid budget');
 const branches=[],conditions=[],axes={a:[10000,5000,1,0,9999],d:[5000,10000,1,0,9999]};
 const add=(k,v)=>{if(valid(v)&&!axes[k].includes(v)&&axes[k].length<40)axes[k].push(v);};
 function walk(n){
  if(n.kind==='case')for(const [condition] of n.branches)branches.push(condition);
  if(n.kind==='between'||(n.kind==='binary'&&['=','!=','<>','<','>','<=','>='].includes(n.op)))conditions.push(n);
  children(n).forEach(walk);
 }
 walk(tree);
 for(const n of conditions){
  if(n.kind==='between'){
   const f=linear(n.value),lo=linear(n.low),hi=linear(n.high);
   if(f&&lo&&hi&&!f[1]&&f[0]===1&&!lo[0]&&!lo[1]&&!hi[0]&&!hi[1])
    for(const v of [lo[2],hi[2],Math.floor((lo[2]+hi[2])/2)])add('a',v-f[2]);
   if(f&&lo&&hi&&!f[0]&&f[1]===1&&!lo[0]&&!lo[1]&&!hi[0]&&!hi[1])
    for(const v of [lo[2],hi[2],Math.floor((lo[2]+hi[2])/2)])add('d',v-f[2]);
  }else{
   for(const [l,r] of [[n.left,n.right],[n.right,n.left]]){
    const f=linear(l),g=linear(r);
    if(f&&g&&!g[0]&&!g[1]){
     if(f[0]&&!f[1])for(const v of [-1,0,1])add('a',(g[2]-f[2]+v)/f[0]);
     if(f[1]&&!f[0])for(const v of [-1,0,1])add('d',(g[2]-f[2]+v)/f[1]);
    }
    if(l.kind==='binary'&&l.op==='%'&&g&&!g[0]&&!g[1]){
     const f=linear(l.left),m=linear(l.right);
     if(f&&m&&!m[0]&&!m[1]&&m[2]>0){
      const k=f[0]&&!f[1]?'a':f[1]&&!f[0]?'d':null;
      if(k)for(let x=0;x<=10000;x++){
       if(value(l,k==='a'?x:0,k==='d'?x:0)===g[2]){add(k,x);if(axes[k].length>=40)break;}
      }
     }
    }
   }
  }
 }
 const pairs=new Map();
 function put(a,d){if(valid(a)&&valid(d))pairs.set(a+','+d,[a,d]);}
 for(const a of axes.a)for(const d of axes.d)put(a,d);
 // Solve affine equality for d at each integer a. Filter by the full branch.
 for(const n of conditions.slice(0,64)){
  if(n.kind!=='binary'||n.op!=='=')continue;
  const l=linear(n.left),r=linear(n.right);if(!l||!r)continue;
  const [x,y,c]=l.map((v,i)=>v-r[i]);
  if(!x&&!y)continue;
  for(let a=0;a<=10000;a++){
   if(y){const d=(-x*a-c)/y;if(valid(d))put(a,d);}
   else if(x*a+c===0)for(const d of axes.d)put(a,d);
  }
 }
 // Reuse the exact repeated-factor witnesses of the earlier planner.
 for(const [a,d] of legacy(tree,16))put(a,d);
 function score([a,d]){
  const hits=branches.reduce((s,n)=>s+Number(truth(value(n,a,d))),0);
  return hits*1000000000+Number(Math.floor(a*(10000-d)/10000)>0)*100000000+a-d/10001;
 }
 return [...pairs.values()].sort((a,b)=>score(b)-score(a)).slice(0,budget);
}
import {planProbes as legacy} from './planner-v2.mjs';
