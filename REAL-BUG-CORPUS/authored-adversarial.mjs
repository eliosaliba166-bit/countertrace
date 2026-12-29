export const fixtures=[
 {id:'authored-null-propagation',label:'Authored synthetic: NULL propagation',contract:{columns:['a'],min:0,max:100,expected:'a'},sql:'case when a=50 then null else a end',expectedVerdict:'ABSTAINED'},
 {id:'authored-fanout-double-count',label:'Authored synthetic: fan-out join double count',contract:{columns:['a'],min:0,max:100,expected:'a'},sql:'select sum(amount) from orders join lines using (order_id)',expectedVerdict:'ABSTAINED'},
 {id:'authored-date-boundary',label:'Authored synthetic: date boundary off by one',contract:{columns:['a'],min:10,max:20,expected:'case when a>10 then a else 0 end'},sql:'case when a>=10 then a else 0 end',expectedVerdict:'COUNTEREXAMPLE_FOUND'},
 {id:'authored-half-rounding',label:'Authored synthetic: half-way rounding',contract:{columns:['a'],min:0,max:10,expected:'floor((a+4)/10)'},sql:'floor((a+5)/10)',expectedVerdict:'COUNTEREXAMPLE_FOUND'},
 {id:'authored-case-order',label:'Authored synthetic: wrong CASE order',contract:{columns:['a'],min:0,max:100,expected:'case when a>50 then 2 else case when a>25 then 1 else 0 end end'},sql:'case when a>50 then 0 else case when a>25 then 1 else 2 end end',expectedVerdict:'COUNTEREXAMPLE_FOUND'}
];
