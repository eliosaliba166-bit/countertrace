import assert from 'node:assert/strict';
import measure from './vendor/convert-units/temperature.mjs';
import mass from './vendor/convert-units/mass.mjs';
import volume from './vendor/convert-units/volume.mjs';
import {contracts,diagnose} from './core.mjs';
// Adapter for the arithmetic interface used by the upstream transform.
const arithmetic={add:(a,b)=>a+b,sub:(a,b)=>a-b,mul:(a,b)=>a*b,div:(a,b)=>a/b};
const upstream=x=>measure.anchors.metric.imperial.transform(x,arithmetic);
const reverse=x=>measure.anchors.imperial.metric.transform(x,arithmetic);
const c=contracts.temperature;
const clean=diagnose(c,upstream);
const missingOffset=diagnose(c,x=>upstream(x)-32);
assert.equal(clean.status,'Contract matches sampled behavior');
assert.equal(missingOffset.status,'Candidate fault identified');
assert.equal(missingOffset.identified,'scale only');
for(const x of [-40,-12.5,0,37,100])assert.ok(Math.abs(reverse(upstream(x))-x)<1e-9);
const ratio=r=>typeof r==='number'?r:r.numerator/r.denominator;
const kgToLb=x=>x*ratio(mass.systems.metric.kg.to_anchor)*ratio(mass.anchors.metric.imperial.ratio)/ratio(mass.systems.imperial.lb.to_anchor);
const litreToGallon=x=>x*ratio(volume.systems.metric.l.to_anchor)*ratio(volume.anchors.metric.imperial.ratio)/ratio(volume.systems.imperial.gal.to_anchor);
const referenceResults={};
for(const [name,fn] of [['mass',kgToLb],['volume',litreToGallon]]){
 const clean=diagnose(contracts[name],fn);
 const faulty=diagnose(contracts[name],x=>fn(x)*.9);
 assert.equal(clean.status,'Contract matches sampled behavior');
 assert.equal(faulty.status,'Candidate fault identified');
 assert.equal(faulty.identified,'scale 90%');
 referenceResults[name]={clean:clean.status,injectedFault:faulty.status};
}
console.log(JSON.stringify({source:'convert-units temperature transform',clean:clean.status,
  injectedFault:missingOffset.status,identified:missingOffset.identified,
  reverseRoundTrips:5,otherReferenceChecks:referenceResults},null,2));
