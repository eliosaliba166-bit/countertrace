const esc=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function surrogateView(report){
 const groups=report.collisions.map((g,i)=>`<section><div class="eyebrow">Collision group ${i+1}</div>
  <h2>Distinct keys share a preimage</h2><ul>${g.witnesses.map(w=>
   `<li><code>${esc(JSON.stringify(w.tuple))}</code><span>Rows ${w.rows.join(', ')}</span></li>`).join('')}</ul>
  <p class="hash">Preimage SHA-256 · ${g.preimageSha256}</p></section>`).join('');
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Countertrace · Key preflight</title><style>
 *{box-sizing:border-box}body{margin:0;background:#0a1420;color:#edf5fb;font:16px/1.55 system-ui,sans-serif}
 main{max-width:960px;margin:auto;padding:24px 20px 60px}header{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #354b5e;padding-bottom:16px}
 a{color:#a0ebd6}a:focus-visible{outline:3px solid #ffd199;outline-offset:3px}
 h1{font-size:clamp(2.2rem,5vw,3.8rem);line-height:1.1;letter-spacing:-.05em;margin:15px 0}
 h2{font-size:1.45rem;letter-spacing:-.03em;margin:5px 0 12px}p,span{color:#b8cbdb}
 .eyebrow{color:#8ee2cb;font-size:.75rem;font-weight:750;letter-spacing:.12em;text-transform:uppercase}
 .hero{padding:28px 0 12px}.metrics,ul{display:flex;gap:10px;flex-wrap:wrap}
 section,.metric{background:#142334;border:1px solid #354b5e;border-radius:15px;padding:18px;margin:10px 0;min-width:0}
 .metric{flex:1;border-left:3px solid #ffd199}.metric strong{display:block;font-size:1.8rem}
 ul{list-style:none;padding:0}li{background:#0e1b29;border:1px solid #354b5e;border-radius:10px;padding:12px;flex:1;min-width:180px}
 li span{display:block;font-size:.85rem}code,.hash{overflow-wrap:anywhere}.hash{font:12px/1.5 monospace}
 @media(max-width:600px){main{padding:16px 12px 40px}header{flex-wrap:wrap}}
 </style></head><body><main><header><strong>Countertrace</strong><a href="/">Agent trace</a></header>
 <div class="hero"><div class="eyebrow">Key preflight / Local fixture</div><h1>Check the surrogate key</h1>
 <p>Distinct string keys can become identical before hashing. Inspect the example witnesses before adopting a key encoding.</p></div>
 <div class="metrics"><div class="metric"><div class="eyebrow">Rows</div><strong>${report.rows}</strong></div>
 <div class="metric"><div class="eyebrow">Distinct tuples</div><strong>${report.distinctTuples}</strong></div>
 <div class="metric"><div class="eyebrow">Collision groups</div><strong>${report.collisionGroups}</strong></div></div>
 ${groups||'<section><h2>No preimage collisions observed</h2></section>'}
 <section><div class="eyebrow">Review next</div><h2>Verify the actual encoding</h2>
 <p>${esc(report.scope)}</p><p>Review compiled SQL, casts, collation and business key semantics. The fixture does not establish collisions in the historical incident.</p>
 <a href="/surrogate.json">Preflight JSON</a></section></main></body></html>`;
}
