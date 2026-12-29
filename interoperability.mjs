import crypto from 'node:crypto';

const sha256=value=>crypto.createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
export function makeAttestation(certificate){
 return {_type:'https://in-toto.io/Statement/v1',subject:[{name:'countertrace-sql-expression',digest:{sha256:sha256(certificate.expression)}},{name:'countertrace-contract',digest:{sha256:sha256(certificate.contract)}}],predicateType:'https://countertrace.dev/attestation/sql-contract/v1',predicate:{verdict:certificate.verdict,engineVersion:certificate.engineVersion,certificateSha256:sha256(certificate)}};
}
export function makeOtelTrace(certificate){
 const traceId=sha256(certificate).slice(0,32),spanId=sha256(certificate.expression).slice(0,16),now=String(BigInt(Date.now())*1000000n);
 return {comment:'OpenTelemetry GenAI conventions are Development status; this is an OTel-style export and was not validated by an OTel Collector.',specVersion:'GenAI conventions Development (2026-12-27)',resourceSpans:[{resource:{attributes:[{key:'service.name',value:{stringValue:'countertrace'}},{key:'gen_ai.operation.name',value:{stringValue:'sql.change.verify'}}]},scopeSpans:[{scope:{name:'countertrace',version:certificate.engineVersion},spans:[{traceId,spanId,name:'countertrace.sql.verify',kind:1,startTimeUnixNano:now,endTimeUnixNano:now,attributes:[{key:'gen_ai.request.model',value:{stringValue:'none'}},{key:'countertrace.engine',value:{stringValue:certificate.engineVersion}},{key:'countertrace.verdict',value:{stringValue:certificate.verdict}},{key:'countertrace.observations',value:{intValue:certificate.probes.length}}],status:{code:certificate.verdict==='COUNTEREXAMPLE_FOUND'?2:1}}]}]}]};
}
export function checkAttestation(attestation,certificate){
 const expected=makeAttestation(certificate);
 return JSON.stringify(attestation)===JSON.stringify(expected)?{valid:true,verdict:expected.predicate.verdict}:{valid:false,reason:'Attestation subject, predicate, or certificate digest mismatch'};
}
