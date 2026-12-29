import {readFileSync} from 'node:fs';
import {rankDbtLearned} from './dbt-learned-rank.mjs';
import {guardedLearnedDbtProbe} from './dbt-open-set-guard.mjs';
import {costAwareHeuristicProbe} from './dbt-learned-probe.mjs';
import {applyDbtFeedback} from './dbt-feedback.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sample={manifest:readFileSync(new URL('./examples/dbt-manifest.json',import.meta.url),'utf8'),
 results:readFileSync(new URL('./examples/dbt-run-results.json',import.meta.url),'utf8')};
export function reviewDbtArtifacts(manifest,results,feedback=null){
 const applied=applyDbtFeedback(manifest,results,feedback),view=applied.results;
 const guarded=guardedLearnedDbtProbe(manifest,view);
 const ranked=rankDbtLearned(manifest,view);
 const baseline=costAwareHeuristicProbe(manifest,view);
 return {state:guarded.state,guard:guarded.guard,learned:guarded.recommendation?.test??null,
  baseline:baseline.recommendation?.test??null,ranking:ranked.ranked.slice(0,10),
  fingerprints:{manifest:applied.manifestSha256,results:applied.incidentResultsSha256},
  feedback:applied.added,
  template:{manifestSha256:applied.manifestSha256,incidentResultsSha256:applied.incidentResultsSha256,
   observations:[...applied.added,...(guarded.recommendation&&applied.added.length<12?
    [{test:guarded.recommendation.test,status:'',runId:''}]:[])]},
  scope:'Synthetic-trained ordering and illustrative guard. No dbt tests are executed; dependency paths cannot establish causation.'};
}
function page(values=sample,error='',r=null){
 const rows=r?.ranking.map((c,i)=>`<li><div class="candidate"><span class="index">${String(i+1).padStart(2,'0')}</span><strong>${esc(c.node)}</strong></div><p>Search score ${c.score.toFixed(3)} · ${c.evidence.length} failed paths · ${c.passingTests.length} passing paths</p>
 <details><summary>Dependency evidence</summary><pre>${esc(JSON.stringify({failed:c.evidence,passed:c.passingTests},null,2))}</pre></details></li>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · dbt evidence review</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1080px;margin:auto;padding:26px 24px 64px}header{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #354b5e;padding-bottom:16px}
 .brand{font-weight:800;letter-spacing:-.03em;color:#a0ebd6;font-size:1.25rem}.tag,.eyebrow,.index{font-size:.74rem;font-weight:750;letter-spacing:.1em;text-transform:uppercase;color:#8ee2cb}
 .hero{padding:34px 0 14px;max-width:760px}h1{font-size:clamp(2.3rem,5vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:10px 0 16px}
 h2,h3{line-height:1.2;letter-spacing:-.025em}h2{font-size:1.5rem;margin:0 0 12px}p{color:#b8cbdb;margin:8px 0 14px}
 section,li,.panel{background:#142334;border:1px solid #354b5e;border-radius:16px;padding:20px;margin:12px 0}
 .decision{border-color:#4b8d7d;background:linear-gradient(115deg,#17352f,#142334 70%)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .metric{background:#0e1b29;border:1px solid #354b5e;border-radius:12px;padding:14px;overflow-wrap:anywhere}.metric strong{display:block;margin-top:5px}
 .candidate{display:flex;align-items:baseline;gap:12px}.index{color:#ffd199}label,strong{font-weight:700}
 textarea{display:block;width:100%;min-height:150px;margin-top:8px;background:#0a1724;color:#edf5fb;border:1px solid #49677d;border-radius:8px;padding:10px;font:14px/1.5 monospace}
 button{background:#a0ebd6;color:#10241f;border:1px solid #a0ebd6;border-radius:24px;padding:11px 22px;font:750 1rem system-ui;cursor:pointer;margin-top:12px}
 a{color:#a0ebd6}pre,li{overflow-wrap:anywhere}pre{white-space:pre-wrap;background:#0a1724;border-radius:10px;padding:12px;font-size:13px;max-height:340px;overflow:auto}
 ul{padding:0;list-style:none}summary{cursor:pointer;color:#a0ebd6;font-weight:650}details>summary{padding:5px 0}
 :focus-visible{outline:3px solid #ffd199;outline-offset:3px}
 @media(max-width:640px){main{padding:16px 12px 40px}.grid{grid-template-columns:1fr}section,li,.panel{padding:14px}header{flex-wrap:wrap}}
 </style></head><body><main><header><span class="brand">Countertrace</span><span class="tag">Local workspace / dbt</span></header>
 <div class="hero"><div class="eyebrow">Evidence investigation</div><h1>Investigate a dbt run</h1>
 <p>Review matching manifest and run-results artifacts. The trained ranker orders possible targets. A separate guard can withhold a next-test suggestion.</p></div>
 ${error?'<section role="alert">'+esc(error)+'</section>':''}
 ${r?`<section class="decision"><div class="eyebrow">Investigation decision</div><h2>${r.state==='recommend'?'Test proposed':'Suggestion withheld'}</h2><p>${esc(r.guard.reason)}</p>
 <div class="grid"><div class="metric"><span class="eyebrow">Learned suggestion</span><strong>${esc(r.learned??'Withheld')}</strong></div>
 <div class="metric"><span class="eyebrow">Deterministic · unguarded</span><strong>${esc(r.baseline??'None')}</strong></div></div><p>${esc(r.scope)}</p></section>
 <section><h2>Candidate evidence</h2><ul>${rows||'<li>No bounded ranking available.</li>'}</ul></section>
 <section><h2>Input fingerprints</h2><pre>${esc(JSON.stringify(r.fingerprints,null,2))}</pre>
 <h3>Supplied follow-up observations</h3><pre>${esc(JSON.stringify(r.feedback,null,2))}</pre>
 <h3>Next feedback template</h3><p>After an authorized separate run, fill any blank status and run ID. Retain earlier observations and the original artifacts. At most 12 follow-ups are supported. Run provenance and configuration are unverified.</p>
 <pre>${esc(JSON.stringify(r.template,null,2))}</pre>
 <details><summary>Guard details</summary><pre>${esc(JSON.stringify(r.guard,null,2))}</pre></details></section>`:''}
 <form method="post" action="/dbt"><section><div class="eyebrow">Source artifacts</div><h2>Review inputs</h2>
 <p>The initial artifacts are synthetic examples. Expand to replace them with your own matching files.</p>
 <details ${error||values!==sample?'open':''}><summary>Edit source artifacts</summary>
 ${['manifest','results'].map(k=>`<p><label for="${k}">${k==='manifest'?'Manifest JSON':'Run results JSON'}</label>
 <textarea id="${k}" name="${k}" required spellcheck="false">${esc(values[k])}</textarea></p>`).join('')}
 <label for="feedback">Follow-up observations JSON · optional</label><textarea id="feedback" name="feedback" spellcheck="false">${esc(values.feedback??'')}</textarea></details>
 <button type="submit">Review artifacts locally</button></section></form><p>Inputs remain in this request. Reports can contain sensitive identifiers. <a href="/">Local review</a></p></main></body></html>`;
}
export async function handleDbtReview(req,res,send){
 if(req.url!=='/dbt')return false;
 if(req.method==='GET'){send(200,page());return true;}
 if(req.method!=='POST'){send(405,'Method not allowed');return true;}
 if(req.headers.origin!=='http://'+req.headers.host||!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')){
  send(403,'Forbidden');return true;
 }
 if(Number(req.headers['content-length']||0)>262144){send(413,page(sample,'Input exceeds 256 KiB'));return true;}
 let values=sample;
 try{
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>262144){send(413,page(sample,'Input exceeds 256 KiB'));return true;}chunks.push(chunk);}
  const p=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  const keys=[...p.keys()];
  if(![2,3].includes(keys.length)||new Set(keys).size!==keys.length||!keys.every(k=>['manifest','results','feedback'].includes(k))||
   !p.has('manifest')||!p.has('results'))throw Error('Expected manifest and results');
  values=Object.fromEntries(p);
  send(200,page(values,'',reviewDbtArtifacts(JSON.parse(values.manifest),JSON.parse(values.results),
   values.feedback?.trim()?JSON.parse(values.feedback):null)));
 }catch(e){send(400,page(values,String(e.message).slice(0,180)));}
 return true;
}
