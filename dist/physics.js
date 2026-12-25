import {V,GOAL,R,clamp} from './world.js';
export function freshBall(){return{p:V(0,R,11),v:V(),spinAngleX:0,spinAngleY:0,spinAngleZ:0,curve:0,active:false,goal:false,saved:false,frame:false,missed:false,contact:null,age:0,impactAge:0,lastCollision:-10}}
export function launch(ball,target,power,curve=0){
 const t=clamp(.93-power*.0045,.45,.82),a=curve*3.7;
 ball.v.set((target.x-.5*a*t*t)/t,(target.y-R+.5*9.81*t*t)/t,-11/t);
 ball.curve=a;ball.active=true;ball.age=0;return Math.round(ball.v.length()*3.6)
}
function closest(p,q,c){let v=q.clone().sub(p);let s=clamp(c.clone().sub(p).dot(v)/Math.max(.000001,v.lengthSq()),0,1);return p.clone().addScaledVector(v,s)}
export function stepBall(ball,dt,keeper){
 if(!ball.active)return;
 const old=ball.p.clone();ball.age+=dt;
 ball.v.x+=ball.curve*dt;ball.v.y-=9.81*dt;
 ball.p.addScaledVector(ball.v,dt);
 ball.spinAngleX-=ball.v.z*dt/R*.55;ball.spinAngleY+=ball.curve*dt*1.5;ball.spinAngleZ+=ball.v.x*dt/R*.35;
 // Pitch friction and bounce; actual center stays above the grass.
 if(ball.p.y<R){ball.p.y=R;if(ball.v.y<0)ball.v.y=Math.abs(ball.v.y)*.43;ball.v.x*=.91;ball.v.z*=.91;if(ball.v.y<.22)ball.v.y=0}
 // Swept sphere collision with the moving keeper's articulated gloves, torso and legs.
 if(!ball.goal&&!ball.missed&&!ball.saved&&ball.p.z<1.9&&ball.p.z>-.4&&ball.v.z<0&&keeper){
  for(const col of keeper.colliders){let cp=col.node.getWorldPosition(V()),point=closest(old,ball.p,cp);if(point.distanceToSquared(cp)<(col.r+R)**2){
    ball.saved=true;ball.contact=point.clone();ball.impactAge=ball.age;ball.p.copy(point);ball.v.set((ball.p.x-cp.x)*7+ball.v.x*.34,Math.max(.75,ball.v.y*.15+1.1),Math.abs(ball.v.z)*.30+1.9);ball.curve=0;break
  }}
 }
 // Cylindrical posts and crossbar, with physical ricochet on the contact normal.
 if(!ball.goal&&ball.age-ball.lastCollision>.08&&Math.abs(ball.p.z)<.42&&ball.v.z<0){
  const w=GOAL.w/2, h=GOAL.h;let normal=null;
  for(let x of [-w,w]){if(ball.p.y>-.1&&ball.p.y<h+.1){let point=closest(V(old.x,0,old.z),V(ball.p.x,0,ball.p.z),V(x,0,0));let n=point.clone().sub(V(x,0,0));if(n.length()<R+GOAL.post)normal=n.normalize()}}
  if(Math.abs(ball.p.x)<w+.15){let point=closest(V(0,old.y,old.z),V(0,ball.p.y,ball.p.z),V(0,h,0)),n=point.clone().sub(V(0,h,0));if(n.length()<R+GOAL.post)normal=n.normalize()}
  if(normal){if(normal.lengthSq()<.01)normal.set(0,0,1);ball.v.reflect(normal).multiplyScalar(.69);if(Math.abs(ball.v.z)<1.2)ball.v.z=1.2;ball.p.addScaledVector(normal,.13);ball.frame=true;ball.contact=ball.p.clone();ball.impactAge=ball.age;ball.lastCollision=ball.age;ball.curve=0}
 }
 if(!ball.goal&&!ball.missed&&old.z>=-.11&&ball.p.z<-.11){
   if(Math.abs(ball.p.x)<GOAL.w/2-R*.60&&ball.p.y<GOAL.h-R*.45&&ball.p.y>0){ball.goal=true;ball.impactAge=ball.age;ball.contact=ball.p.clone()}
   else{ball.missed=true;ball.impactAge=ball.age}
 }
 if(ball.goal){
   const back=-GOAL.depth+R;if(ball.p.z<back){ball.p.z=back;ball.v.z=Math.abs(ball.v.z)*.16;ball.v.x*=.52;ball.v.y*=.6;ball.curve=0}
   const maxX=GOAL.w/2-R;if(Math.abs(ball.p.x)>maxX){ball.p.x=Math.sign(ball.p.x)*maxX;ball.v.x*=-.28}
   if(ball.p.y>GOAL.h-.2){ball.p.y=GOAL.h-.2;ball.v.y=-Math.abs(ball.v.y)*.25}
 }
 if(ball.goal&&ball.age-ball.impactAge>.8||ball.saved&&ball.age-ball.impactAge>.6||ball.missed&&ball.age-ball.impactAge>.52||ball.frame&&ball.age-ball.impactAge>.86||ball.age>2.5)ball.active=false
}
