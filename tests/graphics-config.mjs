import assert from 'node:assert/strict';
import {QUALITY,VENUES,qualityFor} from '../dist/graphics-config.js';
assert.deepEqual(Object.keys(QUALITY),['low','medium','high','ultra']);
assert.equal(Object.keys(VENUES).length,6);
assert.equal(qualityFor('auto',true,false,12),'medium');
assert.equal(qualityFor('auto',false,true,12),'medium');
assert.equal(qualityFor('auto',false,false,12),'high');
assert.equal(qualityFor('ultra',true,true,2),'ultra');
assert.equal(VENUES.rain.weather,'rain');assert.equal(VENUES.winter.weather,'snow');
for(const [i,k] of Object.keys(QUALITY).entries()){if(i){let prev=QUALITY[Object.keys(QUALITY)[i-1]];assert.ok(QUALITY[k].pixel>prev.pixel);assert.ok(QUALITY[k].max>prev.max)}}
for(const v of Object.values(VENUES)){assert.ok(v.turf.every(Number.isFinite));assert.equal(v.direction.length,3)}
console.log('Venue and graphics presets verified');
