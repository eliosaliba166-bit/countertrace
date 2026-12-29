// Parse a deliberately small numeric SQL grammar and emit only validated SQL.
// No user-provided statement text is passed to SQLite.
export function parseExpression(source){
 if(typeof source!=='string'||source.length>20000)throw Error('Expression is too large');
 const tokens=[];let pos=0;
 while(pos<source.length){
  const m=/^(?:\s+|\d+|[A-Za-z_][A-Za-z_0-9]*|<=|>=|<>|!=|[()+*/%=<>-])/.exec(source.slice(pos));
  if(!m)throw Error('Unsupported token at position '+pos);
  pos+=m[0].length;if(!/^\s/.test(m[0]))tokens.push(m[0].toLowerCase());
  if(tokens.length>256)throw Error('Expression is too complex');
 }
 let i=0,depth=0;
 const take=t=>{if(tokens[i]!==t)throw Error('Expected '+t);i++;};
 const prec={or:1,and:2,'=':3,'!=':3,'<>':3,'<':3,'>':3,'<=':3,'>=':3,between:3,'+':4,'-':4,'*':5,'/':5,'%':5};
 function expression(min=0){
  if(++depth>20)throw Error('Expression is too deep');
  let t=tokens[i++],left;
  if(t==='('){left=expression();take(')');}
  else if(t==='-'||t==='not')left={kind:'unary',op:t,value:expression(t==='not'?3:6)};
  else if(t==='floor'){take('(');left={kind:'floor',value:expression()};take(')');}
  else if(t==='case'){
   const branches=[];
   while(tokens[i]==='when'){i++;const condition=expression();take('then');branches.push([condition,expression()]);}
   if(!branches.length)throw Error('CASE requires WHEN');
   take('else');const otherwise=expression();take('end');left={kind:'case',branches,otherwise};
  }else if(t==='a'||t==='d')left={kind:'column',name:t};
  else if(t&&/^\d+$/.test(t)&&t.length<=9&&Number(t)<=100000000)left={kind:'number',value:Number(t)};
  else throw Error('Expected a number, a, d, or supported expression');
  while((prec[tokens[i]]??-1)>=min){
   const op=tokens[i++],p=prec[op];
   if(op==='between'){
    const low=expression(p+1);take('and');const high=expression(p+1);
    left={kind:'between',value:left,low,high};
   }else left={kind:'binary',op,left,right:expression(p+1)};
  }
  depth--;return left;
 }
 const tree=expression();if(i!==tokens.length)throw Error('Unexpected trailing SQL');
 return tree;
}
export function compileExpression(n){
 switch(n.kind){
  case 'number':return String(n.value);
  case 'column':return n.name;
  case 'unary':return '('+n.op+' '+compileExpression(n.value)+')';
  case 'floor':return 'floor('+compileExpression(n.value)+')';
  case 'binary':return '('+compileExpression(n.left)+' '+n.op+' '+compileExpression(n.right)+')';
  case 'between':return '('+compileExpression(n.value)+' between '+compileExpression(n.low)+' and '+compileExpression(n.high)+')';
  case 'case':return '(case '+n.branches.map(([c,v])=>'when '+compileExpression(c)+' then '+compileExpression(v)).join(' ')+
   ' else '+compileExpression(n.otherwise)+' end)';
  default:throw Error('Invalid expression tree');
 }
}
