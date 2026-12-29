import {rank} from './ideas.mjs';
import {writeFile} from 'node:fs/promises';
const csv=['rank,domain,idea,architecture,originality,utility,execution,weighted_score',
 ...rank().map((r,i)=>[i+1,JSON.stringify(r.domain),JSON.stringify(r.name),...r.ratings,r.score].join(','))].join('\n');
await writeFile(new URL('./IDEAS.csv',import.meta.url),csv+'\n');
