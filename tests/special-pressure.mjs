import assert from 'node:assert/strict';
import {makeShot,shotPath,SHOTS,powerQuality,scoreShot} from '../dist/shot-engine.js';
import {pressureScenario,shootoutResult,MODES} from '../dist/match-modes.js';
const aim={x:.15,y:.58},mk=(type,power,curve=0,heat=0)=>makeShot({type,power,curve,aim,heat});
const knuckle=mk('knuckle',.785,1);
assert.equal(knuckle.quality,'perfect');assert.ok(knuckle.knuckle);assert.equal(knuckle.curve,0);assert.ok(knuckle.spin<.3);
let offsets=[];for(let i=1;i<100;i++){const u=i/100;offsets.push(shotPath(knuckle,u)[0]-(knuckle.x*3.66*u))}
assert.ok(Math.max(...offsets.map(Math.abs))>.025,'knuckle still visibly deviates');
assert.ok(Math.max(...offsets.map(Math.abs))<.13,'knuckle never floats across the goal');
assert.ok(mk('knuckle',.83).wobble>knuckle.wobble,'less precise timing swerves more');
const mild=mk('finesse',.58,.79),banana=mk('finesse',.58,.95);
assert.equal(mild.banana,false);assert.equal(banana.banana,true);assert.ok(banana.x>mild.x);
assert.ok(Math.abs(shotPath(banana,.45)[0]-banana.x*3.66*.45)>Math.abs(shotPath(mild,.45)[0]-mild.x*3.66*.45));
assert.equal(mk('finesse',.82,1).banana,false);
for(const power of [.20,.48,.58,.66,.785,.83,.95]) for(const heat of [0,1,2,3]) for(const ax of [-.7,0,.7]){
 const a={x:ax,y:.58};
 const k=makeShot({type:'knuckle',power,curve:1,aim:a,heat});
 const f=makeShot({type:'finesse',power,curve:1,aim:a,heat});
 const fl=makeShot({type:'finesse',power,curve:-1,aim:a,heat});
 // Compare to a straight line through launch and landing: no chaotic wobble.
 for(let i=0;i<=100;i++){let u=i/100;assert.ok(Math.abs(shotPath(k,u)[0]-k.x*3.66*u)<.20)}
 // Curl is a single continuous bow. It is symmetric and bends progressively
 // in the requested direction, with less than 1.25 m of total extra travel.
 assert.ok(f.bend*3.66<1.25);
 let prev=0;
 for(let i=1;i<100;i++){
  const x0=shotPath(f,(i-1)/100)[0],x1=shotPath(f,i/100)[0],x2=shotPath(f,(i+1)/100)[0];
  assert.ok(x2-2*x1+x0>=-1e-9);
  assert.ok(Math.abs((x1-a.x*3.66*i/100)-(a.x*3.66*i/100-shotPath(fl,i/100)[0]))<1e-9);
  prev=x1;
 }
 const airborne=shotPath(k,.5)[1];
 assert.ok(airborne<Math.max(.11,k.y*2.44)+.65,'low-spin shot must not balloon up');
}
for (const type of Object.keys(SHOTS)){
 const mid=(SHOTS[type].low+SHOTS[type].high)/2,shots=[0,1,2,3].map(h=>mk(type,mid,.9,h));
 for(let i=1;i<4;i++){assert.ok(shots[i].travel<shots[i-1].travel);assert.ok(shots[i].speed>shots[i-1].speed)}
 for(const a of shots){assert.deepEqual(shotPath(a,0).map(v=>+v.toFixed(4)),[0,.11,11]);const end=shotPath(a,1);assert.ok(Math.abs(end[0]-a.x*3.66)<1e-6);assert.ok(Math.abs(end[1]-Math.max(.11,a.y*2.44))<1e-6);assert.equal(end[2],0);for(let i=0;i<=20;i++)assert.ok(shotPath(a,i/20).every(Number.isFinite));assert.ok(Number.isFinite(scoreShot(a,aim,5).points))}
}
assert.equal(mk('driven',.75,0,3).surge,true);
assert.equal(mk('panenka',.425,0,3).surge,false);
const tied=[true,true,true,true,false];
const pressure=(p,c,cpuTurn=false)=>pressureScenario({game:'clutch',player:p,cpu:c,cpuTurn,started:true});
assert.equal(pressure(tied,tied).title,'SUDDEN DEATH');
assert.equal(pressure([...tied,true],tied,true).title,'SAVE TO WIN');
assert.equal(pressure([...tied,false],tied,true).title,'MUST SAVE');
assert.equal(shootoutResult([...tied,true],[...tied,false]),'win');
assert.equal(shootoutResult([...tied,false],[...tied,true]),'lose');
assert.equal(pressureScenario({game:'score',started:true,clock:8}).title,'LAST SECONDS');
assert.equal(pressureScenario({game:'score',started:true,misses:2}).title,'LAST CHANCE');
assert.equal(pressureScenario({game:'practice',started:true,streak:14}),null);
assert.equal(pressureScenario({game:'shootout',player:[],cpu:[]}),null);
assert.equal(MODES.clutch.timed,false);
console.log('Special shot and clutch scenarios verified');
