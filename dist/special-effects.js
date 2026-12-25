// Draw the actual flight path, including the bends and flutter. No fake
// second balls are spawned. All geometry is projected from the 3D simulation.
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const hues={knuckle:'#d7f1ff',banana:'#9cffca',surge:'#fff6d0'};
function screen(world,p){const [x,y]=world.project(p.x,p.y,p.z),[ex]=world.project(p.x+.115,p.y,p.z);return{x,y,r:clamp(Math.abs(ex-x),2,35)}}
export function drawSpecial(ctx,world,shot,ball,now){
 if(!shot||!(shot.knuckle||shot.banana||shot.surge))return;
 const u=clamp(shot.t/shot.travel,0,1),impact=shot.impact||0,fade=clamp(1-impact/.24,0,1),p=screen(world,ball.p);
 if(!Number.isFinite(p.x+p.y)||fade<=0)return;
 const color=shot.surge?hues.surge:shot.banana?hues.banana:hues.knuckle;
 if(u>.01){
  const points=[];
  for(let i=0;i<=24;i++){const f=i/24,start=shot.surge?u*.05:Math.max(0,u-.18),q=world.ballPoint(shot,start+(u-start)*f);if(q.clone().applyMatrix4(world.camera.matrixWorldInverse).z>-.65)continue;const k=screen(world,q);if(Number.isFinite(k.x+k.y))points.push({...k,f})}
  ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.globalCompositeOperation='lighter';
  if(points.length>1){
   for(let i=1;i<points.length;i++){const q=points[i],a=points[i-1];ctx.globalAlpha=fade*q.f*(shot.surge?.55:shot.banana?.25:.14);ctx.strokeStyle=color;ctx.lineWidth=Math.max(.9,q.r*(shot.surge?.95:.25)*q.f);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(q.x,q.y);ctx.stroke()}
   // Arc-shaped speed lines, tightly attached to the moving ball.
   if(shot.surge){ctx.globalAlpha=fade*.6;ctx.strokeStyle=color;ctx.lineWidth=1.4;for(let k=1;k<=3;k++){ctx.beginPath();ctx.ellipse(p.x,p.y,p.r*(1.15+k*.55),p.r*(.37+k*.14),now*5+k*.35,0,Math.PI*1.38);ctx.stroke()}}
  }
  ctx.restore()
 }
 if(shot.surge&&u<.65){
  const q=screen(world,world.ballPoint(shot,0)),f=u/.65,rad=q.r*(1+f*(5+shot.heat*3));
  if(Number.isFinite(q.x+q.y)){ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-f)*.72;ctx.strokeStyle=color;ctx.lineWidth=2+(1-f)*shot.heat;ctx.beginPath();ctx.ellipse(q.x,q.y,rad,rad*.54,0,0,Math.PI*2);ctx.stroke();ctx.restore()}
 }
}
