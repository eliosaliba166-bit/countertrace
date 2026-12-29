import {evaluateBoundaryLab} from './boundary-investigation-lab.mjs';
import {writeFile} from 'node:fs/promises';
const report=await evaluateBoundaryLab();
if(process.argv.includes('--save'))await writeFile(new URL('./BOUNDARY-INVESTIGATION-STUDY.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
