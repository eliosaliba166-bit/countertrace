// Minimal behavioral models of selected upstream patches, not full dbt models.
export const scenarios=[
 {id:'shopify-172',repo:'dbt_shopify',pr:172,description:'Line total multiplied by quantity again',
  before:'select sum(a*b) from t',after:'select sum(a) from t',expected:t=>t.reduce((s,r)=>s+r.a,0)},
 {id:'shopify-119',repo:'dbt_shopify',pr:119,description:'Missing media removes inventory rows',
  before:'select count(*) from t join (select distinct id from u) m on t.id=m.id',
  after:'select count(*) from t left join (select distinct id from u) m on t.id=m.id',
  expected:t=>t.length},
 {id:'shopify-152',repo:'dbt_shopify',pr:152,description:'Null cohort month propagates through addition',
  before:'select sum(a+b) from t',after:'select sum(coalesce(a,0)+coalesce(b,0)) from t',
  expected:t=>t.reduce((s,r)=>s+(r.a??0)+(r.b??0),0)},
 {id:'shopify-87',repo:'dbt_shopify',pr:87,description:'Related lifetime aggregate null propagation',
  before:'select sum(a+b) from t',after:'select sum(coalesce(a,0)+coalesce(b,0)) from t',
  expected:t=>t.reduce((s,r)=>s+(r.a??0)+(r.b??0),0)},
 {id:'shopify-78',repo:'dbt_shopify',pr:78,description:'Wrong discount type in conditional sum',
  before:"select sum(case when kind='shipping' then a else 0 end) from t",
  after:"select sum(case when kind='fixed_amount' then a else 0 end) from t",
  expected:t=>t.filter(r=>r.kind==='fixed_amount').reduce((s,r)=>s+r.a,0)},
 {id:'stripe-163',repo:'dbt_stripe',pr:163,description:'Integer division truncates unit price',
  before:'select sum(a/nullif(b,0)) from t',after:'select sum(cast(a as real)/nullif(b,0)) from t',
  expected:t=>t.reduce((s,r)=>s+(r.b?r.a/r.b:0),0)},
 {id:'stripe-171',repo:'dbt_stripe',pr:171,description:'Invoice join omits source relation',
  before:'select sum(t.a) from t join (select distinct id,src from u) x on t.id=x.id',
  after:'select sum(t.a) from t join (select distinct id,src from u) x on t.id=x.id and t.src=x.src',
  expected:(t,u)=>t.reduce((s,r)=>s+(u.some(x=>x.id===r.id&&x.src===r.src)?r.a:0),0)},
 {id:'stripe-88',repo:'dbt_stripe',pr:88,description:'Multiple disputes fan out charge rows',
  before:'select sum(t.a) from t left join u on t.id=u.id and t.src=u.src',
  after:'select sum(t.a) from t left join (select id,src,sum(a) as total from u group by id,src) x on t.id=x.id and t.src=x.src',
  expected:t=>t.reduce((s,r)=>s+r.a,0)},
 {id:'stripe-162',repo:'dbt_stripe',pr:162,description:'Prior zero without positive history is new',
  before:"select sum(case when b=0 then 1 else 0 end) from t",
  after:"select sum(case when c>0 and b=0 then 1 else 0 end) from t",
  expected:t=>t.filter(r=>r.c>0&&r.b===0).length},
 {id:'salesforce-92',repo:'dbt_salesforce',pr:92,description:'Probability percentage missing division by 100',
  before:'select round(sum(a*b)) from t',after:'select round(sum(a*b/100.0)) from t',
  expected:t=>Math.round(t.reduce((s,r)=>s+r.a*r.b,0)/100)}
];
export function dataset(seed,edge){
 let state=seed>>>0||1;
 const next=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};
 const pick=a=>a[next()%a.length];
 function row(i){
  const b=edge?pick([0,1,2,3,25,50,75,100]):1+next()%100;
  return {id:next()%4,src:next()%3,
   a:edge?pick([0,1,5,19,99,100,101,250]):next()%251,
   b,c:edge&&next()%4===0?null:next()%101,
   kind:pick(['shipping','fixed_amount','percentage'])};
 }
 const make=()=>Array.from({length:1+next()%6},(_,i)=>row(i));
 const t=make(),u=make();
 for(const r of t){
  if(next()%(edge?3:12)===0)r.a=null;
  if(next()%(edge?3:12)===0)r.b=null;
 }
 return {t,u};
}
