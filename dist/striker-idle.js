// Small, asynchronous human movements layered onto the first recorded pose.
// Time is in seconds. This same respiratory cycle drives the cold-air breath.
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export function breathing(time){
 const seconds=time+.13*Math.sin(time*.66),phase=((seconds%3.65)+3.65)%3.65/3.65;
 const chest=phase<.43?smooth(phase/.43):1-smooth((phase-.43)/.57);
 // Air comes out in a soft, separate exhalation rather than a constant stream.
 const exhale=phase<.46||phase>.90?0:Math.sin(Math.PI*(phase-.46)/.44)**.8;
 return {phase,chest,exhale};
}
export function idleBlend(mode,run=0){
 if(mode==='ready'||mode==='charging')return 1;
 return mode==='striking'?1-smooth(run/.165):0;
}
export function idleMotion(time){
 const breath=breathing(time);
 // Alternate support legs at different intervals from breathing and head
 // scanning. The varied timing avoids the appearance of a looping bob.
 const shift=Math.sin(time*1.32+.71)*.065+Math.sin(time*.47+1.8)*.013;
 const settle=Math.sin(time*.82+.3),b=breath.chest-.5;
 const scan=Math.sin(time*.73-.4),glance=scan*scan*scan;
 const check=Math.max(0,Math.sin(time*.94+1.7))**5;
 return {
  breath,shift,
  hipY:-.022-.011*Math.abs(Math.sin(time*1.32+.71))+.015*b,
  hipZ:.018*settle+.006*b,
  hipTwist:.031*Math.sin(time*.68+.55),
  spinePitch:.026+.030*b+.020*settle,
  spineRoll:-shift*.78,
  spineYaw:-.027*Math.sin(time*.68+.55)+.018*Math.sin(time*1.16),
  headYaw:-.20*glance-.065-.075*breath.exhale,
  headPitch:.10*check-.040*b,
  headRoll:.028*Math.sin(time*.88+1.1),
  armL:.060*Math.sin(time*1.06+.85),
  armR:.070*Math.sin(time*.91+2.5),
  elbowL:.065*Math.sin(time*.79+2),
  elbowR:.071*Math.sin(time*.83+.1),
  handL:.055*Math.sin(time*1.55+.6),
  handR:.060*Math.sin(time*1.41+2.1),
  heelL:Math.max(0,Math.sin(time*1.32+.71))**5*.095,
  heelR:Math.max(0,-Math.sin(time*1.32+.71))**5*.095
 };
}
