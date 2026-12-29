export function planProbes(tree,budget=8){
 if(![4,8,16].includes(budget))throw Error('Invalid budget');
 const axes={a:[10000,5000,1,0,9999],d:[5000,10000,1,0,9999]},products=[],powers=[],tests=[];
 function add(k,v){if(Number.isInteger(v)&&v>=0&&v<=10000&&!axes[k].includes(v))axes[k].push(v);}
 const col=n=>n?.kind==='column'?n.name:null;
 const num=n=>n?.kind==='number'?n.value:null;
 function factors(n){
  if(col(n))return [col(n)];
  if(n?.kind!=='binary'||n.op!=='*')return [];
  const l=factors(n.left),r=factors(n.right);
  return l.length&&r.length&&l.length+r.length<=6?[...l,...r]:[];
 }
 function integerRoot(value,degree){
  if(value===0)return 0;
  let lo=0,hi=10000;
  while(lo<=hi){
   const m=Math.floor((lo+hi)/2);let p=1;
   for(let j=0;j<degree&&p<=value;j++)p*=m;
   if(p===value)return m;
   if(p<value)lo=m+1;else hi=m-1;
  }
  return null;
 }
 function visit(n){
  if(!n||typeof n!=='object')return;
  if(n.kind==='binary'&&['=','<','>','<=','>=','!=','<>'].includes(n.op)){
   for(const [l,r] of [[n.left,n.right],[n.right,n.left]]){
    const k=col(l),v=num(r);
    if(k&&v!==null){for(const x of [v,v-1,v+1])add(k,x);tests.push({kind:'direct',k,v,op:n.op});}
    if(n.op==='='&&l?.kind==='binary'&&l.op==='*'&&v!==null){
     const x=col(l.left),y=col(l.right);
     if(x&&y&&x!==y&&v>0){products.push(v);}
     const fs=factors(l);
     if(fs.length>=2&&fs.every(k=>k===fs[0])&&v>=0){
      const root=integerRoot(v,fs.length);
      if(root!==null){powers.push([fs[0],root]);add(fs[0],root);}
     }
    }
   }
  }
  if(n.kind==='between'&&col(n.value)){
   for(const v of [num(n.low),num(n.high)])if(v!==null)for(const x of [v,v-1,v+1])add(col(n.value),x);
  }
  for(const v of Object.values(n)){
   if(Array.isArray(v))for(const x of v){if(Array.isArray(x))x.forEach(visit);else visit(x);}
   else if(v&&typeof v==='object')visit(v);
  }
 }
 visit(tree);
 const pairs=new Map(),put=(a,d)=>{if(Number.isInteger(a)&&Number.isInteger(d)&&a>=0&&a<=10000&&d>=0&&d<=10000)pairs.set(a+','+d,[a,d]);};
 for(const a of axes.a.slice(0,30))for(const d of axes.d.slice(0,30))put(a,d);
 for(const p of products.slice(0,20))for(let a=1;a<=10000;a++)if(p%a===0)put(a,p/a);
 function score([a,d]){
  let hits=0;
  for(const p of products)hits+=Number(a*d===p);
  for(const [k,v] of powers)hits+=Number((k==='a'?a:d)===v);
  for(const t of tests)if(t.op==='=')hits+=Number((t.k==='a'?a:d)===t.v);
  return hits*1000000000+Number(Math.floor(a*(10000-d)/10000)>0)*100000000+a-d/10001;
 }
 return [...pairs.values()].sort((a,b)=>score(b)-score(a)).slice(0,budget);
}
