import assert from 'node:assert/strict';
import {humanPlan,standingPlan,moveKeeper,keeperTiming} from '../dist/keeper-play.js';
import {goalOutcome,keeperMotion,saveDetails,makeShot,SHOTS} from '../dist/shot-engine.js';
import {cpuChoice} from '../dist/match-modes.js';
const left=humanPlan(0,-1,true,.40),right=humanPlan(0,1,true,.40);
assert.ok(left.go>0&&right.go<0,'direction maps to the keeper camera');
assert.ok(moveKeeper(0,-1,.10)>0);
assert.equal(moveKeeper(0,1,500),-.47);
for (const direction of [-1,1]) {
 for(const high of [true,false]){
  const a={x:-direction*.76,y:high?.77:.20,travel:.9,type:'driven'};
  const result=(d,h,t)=>goalOutcome(a,keeperMotion(humanPlan(0,d,h,t),a.travel));
  assert.equal(result(direction,high,.5),'save');
  assert.equal(result(-direction,high,.5),'goal');
  assert.equal(result(direction,!high,.5),'goal');
  assert.equal(result(direction,high,-.7),'goal');
  assert.equal(result(direction,high,.86),'goal');
  assert.equal(goalOutcome(a,keeperMotion(standingPlan(0),a.travel)),'goal');
 }
}
assert.equal(keeperTiming(left,.9),'GOOD TIMING');
assert.equal(saveDetails({x:0,y:.45},{x:0,dir:0}).kind,'catch');
assert.equal(saveDetails({x:0,y:.11},{x:0,dir:0}).kind,'foot');
assert.equal(saveDetails({x:.85,y:.80},{x:.8,dir:1}).kind,'tip');
let checked=0,correct=0,wrong=0;
for(let seed=1;seed<=100;seed++)for(let i=0;i<5;i++){
 const p=cpuChoice(seed,i),c=SHOTS[p.type],a=makeShot({aim:p.aim,power:p.quality<.12?c.high+.055:(c.low+c.high)/2+(p.quality-.5)*.065,curve:p.curve,type:p.type});a.travel=Math.max(.87,a.travel*1.28);
 if(['miss','wood','short'].includes(goalOutcome(a,standingPlan(0))))continue;
 const dir=Math.abs(a.x)<.25?0:-Math.sign(a.x),high=a.y>.49,at=a.travel-.39;
 const saved=(plan)=>goalOutcome(a,keeperMotion(plan,a.travel))==='save';
 checked++;correct+=saved(humanPlan(0,dir,high,at));wrong+=saved(humanPlan(0,dir===0?1:-dir,!high,at));
}
assert.ok(correct/checked>.90&&wrong/checked<.05);
console.log('Keeper regression passed:',{checked,correct,wrong});
