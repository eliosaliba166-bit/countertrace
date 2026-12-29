import {readBoundedUtf8} from './audit-csv.mjs';
import {estimateValue} from './value-model.mjs';
try{
 const [path,...extra]=process.argv.slice(2);
 if(!path||extra.length)throw Error('Usage: node estimate-value.mjs assumptions.json');
 console.log(JSON.stringify(estimateValue(JSON.parse(await readBoundedUtf8(path))),null,2));
}catch(e){console.error(e.message);process.exitCode=1;}
