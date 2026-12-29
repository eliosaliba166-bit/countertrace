export const cleanControls=[
 {id:'identity',sql:'a',expected:'a'},
 {id:'whole-tens',sql:'floor(a/10)',expected:'floor(a/10)'},
 {id:'same-branch',sql:'case when a between 20 and 30 then a+1 else a end',expected:'case when a between 20 and 30 then a+1 else a end'},
 {id:'modulo',sql:'a%3',expected:'a%3'},
 {id:'boundary-identity',sql:'case when a=50 then a else a end',expected:'a'}
].map(x=>({ ...x,contract:{columns:['a'],min:0,max:100,expected:x.expected} }));
