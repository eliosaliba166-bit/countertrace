// Yield one strict CSV row at a time. Slice ordinary fields from the input
// instead of building a string one character at a time.
export function* iterateCsv(text,{maxRows=Infinity,maxColumns=Infinity,maxFieldLength=Infinity}={}){
 let row=[],quoted=false,closed=false,rows=0,parts=null,partLength=0,value='';
 let start=text.charCodeAt(0)===0xfeff?1:0;
 const cell=end=>{
  if(row.length>=maxColumns)throw Error('CSV column limit exceeded');
  const field=closed?value:text.slice(start,end);
  if(field.length>maxFieldLength)throw Error('CSV field limit exceeded');
  row.push(field);closed=false;value='';parts=null;partLength=0;
 };
 const finish=()=>{if(rows>=maxRows)throw Error('CSV row limit exceeded');rows++;};
 for(let i=start;i<text.length;i++){
  const c=text[i];
  if(quoted){
   if(c==='"'){
    if(text[i+1]==='"'){
     if(partLength+i-start+1>maxFieldLength)throw Error('CSV field limit exceeded');
     parts??=[];parts.push(text.slice(start,i),'"');partLength+=i-start+1;start=i+2;i++;
    }else{
     value=parts?(parts.push(text.slice(start,i)),parts.join('')):text.slice(start,i);
     if(value.length>maxFieldLength)throw Error('CSV field limit exceeded');
     quoted=false;closed=true;start=i+1;
    }
   }else if(partLength+i-start+1>maxFieldLength)throw Error('CSV field limit exceeded');
  }else if(c==='"'){
   if(closed||i!==start)throw Error('Unexpected quote');
   quoted=true;start=i+1;
  }else if(c===','){
   cell(i);start=i+1;
  }else if(c==='\n'||c==='\r'){
   cell(i);finish();yield row;row=[];
   if(c==='\r'&&text[i+1]==='\n')i++;
   start=i+1;
  }else{
   if(closed)throw Error('Unexpected character after closing quote');
   if(i-start+1>maxFieldLength)throw Error('CSV field limit exceeded');
  }
 }
 if(quoted)throw Error('Unclosed quoted field');
 if(closed||start<text.length||row.length){cell(text.length);finish();yield row;}
}
