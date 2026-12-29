import {createSqliteIncident,runLocalDbtScenario,scenarios} from './dbt-sqlite-agent.mjs';
import {runCoverageAgent} from './dbt-coverage-agent.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={'clean':'Clean control','staging-scale':'Staging scale error','orders-scale':'Order scale error',
 'duplicate-orders':'Duplicate orders','dual-scale':'Two scale errors','missing-order':'Missing order',
 'compensating':'Compensating errors · final check passes','compensating-upstream-check':'Compensating errors · upstream check fails',
 'invalid-source':'Invalid source values'};
function page(result=null,error='',coverage=null){
 const comparison=coverage?'<section class="decision"><span class="tag">Critical boundary policy</span>'+
  '<h2>Proactive coverage comparison</h2><p>'+esc(coverage.reason)+'</p>'+
  '<p>Reactive follow-up checks '+result.observations.length+' · Coverage follow-up checks '+coverage.observations.length+'</p>'+
  '<h3>Observed boundaries</h3><ul>'+coverage.observations.map(o=>'<li><strong>'+esc(o.test)+'</strong><p>'+esc(o.status)+'</p></li>').join('')+
  '</ul><p>Unobserved boundaries '+esc(coverage.unobserved?coverage.unobserved.join(', ')||'None':'Not assessed')+
  '</p><p>Fixed policy for this critical synthetic pipeline. A discrepancy does not establish its cause.</p></section>':'';
 const rows=result?.trace.map((t,i)=>`<li><span class="tag">${String(i+1).padStart(2,'0')} · ${esc(t.stage)}</span>
 <strong>${esc(t.test??'No further test')}</strong><p>${esc(t.stage==='plan'?t.policy??'Policy withheld':t.status)}
 ${t.violations===undefined?'':' · '+t.violations+' differing groups'}</p></li>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Agent lab</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:1080px;margin:auto;padding:24px 20px 60px}header{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #354b5e;padding-bottom:16px}
 .brand,a{color:#a0ebd6;font-weight:750}.tag{color:#8ee2cb;font-size:.75rem;font-weight:750;letter-spacing:.09em;text-transform:uppercase}
 h1{font-size:clamp(2.3rem,5vw,4rem);line-height:1.05;letter-spacing:-.055em;margin:12px 0}h2{line-height:1.2}
 p{color:#b8cbdb}section,li{background:#142334;border:1px solid #354b5e;border-radius:16px;padding:18px;margin:12px 0}
 .hero{max-width:760px;padding:32px 0 14px}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 .decision{border-color:#4b8d7d;background:linear-gradient(115deg,#17352f,#142334 70%)}
 li strong{display:block;overflow-wrap:anywhere}ul{list-style:none;padding:0}select,button{font:700 1rem system-ui;padding:10px 16px;border-radius:10px}
 select{background:#0a1724;color:#edf5fb;border:1px solid #49677d}button{background:#a0ebd6;color:#10241f;border:0;cursor:pointer}
 :focus-visible{outline:3px solid #ffd199;outline-offset:3px}@media(max-width:640px){.grid{grid-template-columns:1fr}header,form{display:flex;flex-wrap:wrap}}
 </style></head><body><main><header><span class="brand">Countertrace</span><span class="tag">Local agent lab</span></header>
 <div class="hero"><span class="tag">Autonomous investigation</span><h1>Trace a data discrepancy</h1>
 <p>Run a bounded investigation on synthetic payment data. The agent selects allowlisted, read-only SQLite checks and records each result.</p></div>
 ${error?'<section role="alert">'+esc(error)+'</section>':''}
 <section><form method="post" action="/dbt-agent"><label for="scenario">Scenario </label>
 <select id="scenario" name="scenario">${scenarios.map(s=>`<option value="${s}" ${(result?.scenario??'staging-scale')===s?'selected':''}>${esc(labels[s])}</option>`).join('')}</select>
 <button type="submit">Run local agent</button></form></section>
 ${result?`<section class="decision"><span class="tag">Investigation outcome</span><h2>${result.state==='review'?'Review required':result.state==='budget'?'Budget exhausted':'Evidence insufficient'}</h2>
 <p>${esc(result.reason)}</p><div class="grid">${result.boundaries.map(b=>`<section><span class="tag">${esc(b.boundary)}</span><strong style="display:block">${esc(b.status)}</strong></section>`).join('')}</div>
 <p>${esc(result.scope)}</p></section><h2>Initial observations</h2><ul>${result.initial.map(r=>`<li><strong>${esc(r.unique_id)}</strong><p>${esc(r.status)}</p></li>`).join('')}</ul>
 ${comparison}<h2>Execution trace</h2><ul>${rows}</ul>`:''}
 <p>Local synthetic data only. Boundary checks can reveal discrepancies and still leave the root cause unresolved.</p>
 <a href="/">Local review</a></main></body></html>`;
}
export async function handleLocalDbtAgent(req,res,send){
 if(req.url!=='/dbt-agent')return false;
 if(req.method==='GET'){send(200,page());return true;}
 if(req.method!=='POST'){send(405,'Method not allowed');return true;}
 if(req.headers.origin!=='http://'+req.headers.host||!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']||'')){
  send(403,'Forbidden');return true;
 }
 if(Number(req.headers['content-length']||0)>1024){send(413,page(null,'Request too large'));return true;}
 try{
  const chunks=[];let n=0;
  for await(const chunk of req){n+=chunk.length;if(n>1024){send(413,page(null,'Request too large'));return true;}chunks.push(chunk);}
  const p=new URLSearchParams(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)));
  if([...p.keys()].length!==1||!scenarios.includes(p.get('scenario')))throw Error('Unknown scenario');
  const scenario=p.get('scenario'),result=await runLocalDbtScenario(scenario);
  const incident=createSqliteIncident(scenario);
  let coverage;
  try{coverage=await runCoverageAgent(incident.manifest,incident.results,async id=>incident.observe(id));}
  finally{incident.close();}
  send(200,page(result,'',coverage));
 }catch(e){send(400,page(null,String(e.message).slice(0,160)));}
 return true;
}
