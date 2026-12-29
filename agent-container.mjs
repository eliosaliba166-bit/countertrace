import {createAgentDemoServer} from './agent-demo-server.mjs';
const raw=process.env.PORT??'4283';
if(!/^\d+$/.test(raw)||Number(raw)>65535)throw Error('Invalid PORT');
const host=process.env.COUNTERTRACE_BIND_HOST??'0.0.0.0';
if(!['127.0.0.1','0.0.0.0'].includes(host))throw Error('Invalid bind host');
const server=createAgentDemoServer({publicOrigin:process.env.COUNTERTRACE_PUBLIC_ORIGIN||null});
server.listen(Number(raw),host,()=>{
 console.log('Countertrace agent listening on port '+server.address().port);
});
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
