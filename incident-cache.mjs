// Bound expensive incident executions. Cached reads and identical in-flight
// requests do not consume launch capacity. The proxy must still limit HTTP load.
export function createIncidentCache({run,now=()=>performance.now(),ttlMs=15000,
 maxConcurrent=2,maxStarts=60,windowMs=60000}={}){
 if(typeof run!=='function'||typeof now!=='function'||
  ![ttlMs,maxConcurrent,maxStarts,windowMs].every(n=>Number.isSafeInteger(n)&&n>0))
  throw Error('Invalid incident cache configuration');
 const cache=new Map(),inFlight=new Map();
 let windowStart=now(),starts=0;
 const limit=(code,retryAfter)=>Object.assign(Error(code),{code,retryAfter});
 return async function getIncident(key){
  const time=now();
  if(time<windowStart||time-windowStart>=windowMs){windowStart=time;starts=0;}
  const entry=cache.get(key);
  if(entry&&time<entry.expires)return entry.result;
  if(entry)cache.delete(key);
  if(inFlight.has(key))return inFlight.get(key);
  if(inFlight.size>=maxConcurrent)throw limit('BUSY',1);
  if(starts>=maxStarts)throw limit('RATE_LIMIT',Math.max(1,Math.ceil((windowStart+windowMs-time)/1000)));
  starts++;
  const task=Promise.resolve().then(()=>run(key)).then(result=>{
   cache.set(key,{result,expires:now()+ttlMs});return result;
  });
  inFlight.set(key,task);
  try{return await task;}finally{if(inFlight.get(key)===task)inFlight.delete(key);}
 };
}
