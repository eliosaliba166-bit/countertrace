import {readBoundedUtf8} from './audit-csv.mjs';
import {verifyTwoColumnExport} from './two-column-export-audit.mjs';
const [csv,report,...extra]=process.argv.slice(2);
if(!csv||!report||extra.length){console.error('Usage: node verify-two-column-export.mjs <csv> <report.json>');process.exitCode=2;}
else{
 try{
  const [input,evidence]=await Promise.all([csv,report].map(readBoundedUtf8));
  verifyTwoColumnExport(input,JSON.parse(evidence));
  console.log('Report replay matches supplied CSV. Source authenticity is not verified.');
 }catch(error){console.error(String(error.message).slice(0,200));process.exitCode=1;}
}
