// View-relative controls; the CPU shot is chosen before the player commits.
export const HUMAN_KEEPER={name:'YOUR KEEPER',hint:'Read the striker. Time your dive.',shirt:0x27c9a1,trim:0x12443d,scale:1,reach:1};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const READY_TIME=1.65;
export function moveKeeper(base,screenDir,dt){return clamp(base-screenDir*dt*.58,-.47,.47)}
export function humanPlan(base,screenDir,high,at){
 const target=screenDir===0?0:-screenDir*.83,go=clamp(target,base-.93,base+.93),dir=Math.abs(go-base)>.08?Math.sign(go-base):0;
 return {base,go,dir,dy:high?.79:.20,delay:at,duration:dir?(high?.39:.32):.30,manual:true,committed:true,commitAt:at,vertical:!dir&&high,crouch:!dir&&!high,reach:1.05,age:0,landedSound:false}
}
export function standingPlan(base){return {base,go:base,dir:0,dy:.42,delay:Infinity,duration:.35,manual:true,committed:false,vertical:false,crouch:false,reach:1,age:0,landedSound:false}}
export function keeperTiming(plan,travel){
 if(!plan.committed)return 'NO DIVE';
 if(travel-plan.commitAt>plan.duration+.43)return 'EARLY DIVE';
 if(travel-plan.commitAt<.19)return 'LATE DIVE';
 return 'GOOD TIMING'
}
