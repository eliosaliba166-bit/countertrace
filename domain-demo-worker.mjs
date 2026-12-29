import {parentPort} from 'node:worker_threads';
import {readFile} from 'node:fs/promises';
import {createObserver} from './jaffle-live-adapter.mjs';
import {verifyLineageDomain} from './verify-lineage-domain.mjs';
try{
 const [spec,domains]=await Promise.all([
  readFile(new URL('./jaffle-lineage-example.json',import.meta.url),'utf8').then(JSON.parse),
  readFile(new URL('./jaffle-domains.json',import.meta.url),'utf8').then(JSON.parse)]);
 const tool=await createObserver();
 let result;
 try{result=verifyLineageDomain(spec,tool.observe.bind(tool),domains,{maxCalls:7000});}
 finally{await tool.close();}
 parentPort.postMessage({result});
}catch(error){parentPort.postMessage({error:String(error.message||error)});}
