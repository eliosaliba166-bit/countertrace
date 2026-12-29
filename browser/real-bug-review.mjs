const body=document.getElementById('cases'),status=document.getElementById('status');
const response=await fetch('./real-bug-corpus.json');if(!response.ok)throw Error('Could not load reviewed corpus');
const corpus=await response.json();
for(const record of corpus.records){
 const row=document.createElement('tr'),pr=document.createElement('td'),link=document.createElement('a'),license=document.createElement('td'),state=document.createElement('td'),summary=document.createElement('td');
 link.href=record.prUrl;link.rel='noreferrer';link.textContent=`${record.repo} #${record.pr}`;pr.append(link);
 license.textContent=record.license;state.textContent=record.status;summary.textContent=`${record.title}. ${record.description} ${record.reason||''}`;
 row.append(pr,license,state,summary);body.append(row);
}
status.textContent=`Loaded ${corpus.records.length} reviewed maintainer fixes.`;
