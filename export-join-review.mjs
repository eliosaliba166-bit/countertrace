import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {readBoundedUtf8} from './audit-csv.mjs';
import {planJoinCanary} from './join-canary.mjs';
import {renderJoinReview} from './build-join-review.mjs';

export function prepareImportedItem(text){
 const snapshot=JSON.parse(text),plan=planJoinCanary(snapshot),limit=100;
 const preview={limit,orders:snapshot.orders.length,customers:snapshot.customers.length,joined:snapshot.joined.length};
 const sample={
  orders:snapshot.orders.slice(0,limit).map(({rid,orderId,customerId})=>({rid,orderId,customerId})),
  customers:snapshot.customers.slice(0,limit).map(({id})=>({id})),
  joined:snapshot.joined.slice(0,limit).map(({rid})=>({rid}))
 };
 const inputSha256=createHash('sha256').update(text,'utf8').digest('hex');
 return {name:'Imported snapshot',description:'Analysis uses the full supplied snapshot. The source preview is bounded.',
  inputSha256,preview,snapshot:sample,plan};
}
export async function prepareImportedReview(text){
 return renderJoinReview([prepareImportedItem(text)]);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [input,output,...extra]=process.argv.slice(2);
  if(!input||!output||extra.length)throw Error('Usage: node export-join-review.mjs snapshot.json new-review.html');
  const html=await prepareImportedReview(await readBoundedUtf8(input));
  await writeFile(output,html,{flag:'wx',encoding:'utf8'});
  console.log('Created local review page. It contains a bounded source preview and input fingerprint.');
 }catch(error){console.error(error.message);process.exitCode=2;}
}
