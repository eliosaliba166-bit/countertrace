import {reviewArtifacts} from './dbt-artifact-review.mjs';
self.onmessage=({data})=>{
 try{
  if(typeof data.manifest!=='string'||typeof data.results!=='string'||
   data.manifest.length>25*1024*1024||data.results.length>10*1024*1024)throw Error('Artifact size limit exceeded');
  self.postMessage({ok:true,report:reviewArtifacts(JSON.parse(data.manifest),JSON.parse(data.results))});
 }catch(e){self.postMessage({ok:false,error:String(e.message).slice(0,250)});}
};
