import {readBoundedUtf8} from './audit-csv.mjs';
import {reviewPaymentBoundary} from './payment-boundary.mjs';
const [path,...extra]=process.argv.slice(2);
try{
 if(!path||extra.length)throw Error('Usage: node inspect-payment-boundary.mjs packet.json');
 console.log(JSON.stringify(reviewPaymentBoundary(JSON.parse(await readBoundedUtf8(path))),null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
