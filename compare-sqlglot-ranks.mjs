import {readFileSync,writeFileSync} from 'node:fs';
import {predictDataTrace} from './datatrace-paired-study.mjs';
import {createHash} from 'node:crypto';
const read=name=>JSON.parse(readFileSync(new URL(name,import.meta.url),'utf8'));
const legacy=read('DATATRACE-STATIC-FIXTURE.json'),scoped=read('SQLGLOT-RELATION-COMPARISON.json');
const id=s=>s?.startsWith('model:')?'model.dt.'+s.slice(6):s?.startsWith('table:')?'source.dt.'+s.slice(6):null;
const rows=legacy.tasks.map(t=>{
 const target=id(t.goldNode),a=predictDataTrace(legacy.projects[t.project],t.observed),
  b=predictDataTrace(scoped.projects[t.project],t.observed);
 const rank=ranking=>target&&ranking.includes(target)?ranking.indexOf(target)+1:0;
 return {id:t.id,legacyRank:rank(a.learned),scopedRank:rank(b.learned),
  sameRanking:JSON.stringify(a.learned)===JSON.stringify(b.learned)};
});
const summary=key=>({top1:rows.filter(r=>r[key]===1).length,top3:rows.filter(r=>r[key]>0&&r[key]<=3).length});
const sources={};
for(const name of ['compare-sqlglot-ranks.mjs','SQLGLOT-RELATION-COMPARISON.json','DATATRACE-STATIC-FIXTURE.json','datatrace-paired-study.mjs'])
 sources[name]=createHash('sha256').update(readFileSync(new URL(name,import.meta.url))).digest('hex');
const report={scope:'Previously inspected DataTrace tasks. Scoped SQLGlot graph versus regex graph using the same ranker. Exact-node scoring only, no fresh holdout.',sources,
 legacy:summary('legacyRank'),scoped:summary('scopedRank'),sameRankings:rows.filter(r=>r.sameRanking).length,rows};
const url=new URL('SQLGLOT-RANK-COMPARISON.json',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(url,JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--verify')&&JSON.stringify(readFileSync(url,'utf8'))!==JSON.stringify(JSON.stringify(report,null,2)+'\n'))throw Error('Rank comparison differs');
console.log(JSON.stringify({legacy:report.legacy,scoped:report.scoped,sameRankings:report.sameRankings}));
