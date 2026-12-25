// Distinct lightning and supercharged plasma tiers. All trailing points are
// projected from the true ball trajectory; no screen-space fake direction.
import {drawFireBall} from './fire-effects.js?v=15';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),TAU=Math.PI*2;
const palette=[null,null,{core:'#eafaff',bright:'#80e5ff',rgb:'67,170,255',dark:'#517bff'},{core:'#fff8dd',bright:'#ffbdfc',rgb:'241,83,255',dark:'#ff9b30'}];
function project(world,p){const [x,y]=world.project(p.x,p.y,p.z),[e]=world.project(p.x+.115,p.y,p.z);return{x,y,r:clamp(Math.abs(e-x),2,44)}}
function line(ctx,points,color,width){if(points.length<2)return;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke()}
export function drawHeat(ctx,world,ball,shot,time,age,level){
 if(!level)return;
 if(level===1){drawFireBall(ctx,world,ball,shot,time,age);return}
 const p=project(world,ball.p),c=palette[level],u=shot?clamp(shot.t/shot.travel,0,1):0,r=p.r;
 if(!Number.isFinite(p.x+p.y+r))return;
 ctx.save();ctx.globalCompositeOperation='lighter';
 const fade=shot?clamp(1-(shot.impact||0)/.3,0,1):1;
 if(shot&&u>.01&&fade>0){
  const nodes=[];for(let i=0;i<=26;i++){let f=i/26,wp=world.ballPoint(shot,u*(.08+.92*f));if(wp.clone().applyMatrix4(world.camera.matrixWorldInverse).z>-.8)continue;const q=project(world,wp);if(Number.isFinite(q.x+q.y)&&Math.abs(q.x)<world.canvas.clientWidth*3)nodes.push({...q,f})}
  if(nodes.length>1){ctx.globalAlpha=fade;
   const a=nodes[0],b=nodes.at(-1);let grad=ctx.createLinearGradient(a.x,a.y,b.x,b.y);grad.addColorStop(0,'rgba('+c.rgb+',0)');grad.addColorStop(.55,'rgba('+c.rgb+',.32)');grad.addColorStop(1,c.bright);
   for(let j=nodes.length-1;j>0;j--){let q=nodes[j],t=q.f;line(ctx,[nodes[j-1],q],grad,q.r*(level===3?3.9:2.8)*t);line(ctx,[nodes[j-1],q],c.core,Math.max(.65,q.r*.40*t))}
   for(let k=0;k<(level===3?7:5);k++){const pts=nodes.map((q,i)=>{let n=nodes[Math.min(nodes.length-1,i+1)],prev=nodes[Math.max(0,i-1)],dx=n.x-prev.x,dy=n.y-prev.y,d=Math.hypot(dx,dy)||1;let off=Math.sin(i*1.65+k*4+time*24)*q.r*(.65+k*.22)*q.f;return{x:q.x-dy/d*off,y:q.y+dx/d*off}});line(ctx,pts,k%2?c.bright:c.dark,Math.max(.8,r*.12));line(ctx,pts,c.core,.6)}
  }
 }
 ctx.globalAlpha=1;
 let g=ctx.createRadialGradient(p.x,p.y,r*.45,p.x,p.y,r*(level===3?4.5:3.6));g.addColorStop(0,'rgba('+c.rgb+',.14)');g.addColorStop(.35,'rgba('+c.rgb+',.46)');g.addColorStop(1,'rgba('+c.rgb+',0)');ctx.fillStyle=g;ctx.fillRect(p.x-r*5,p.y-r*5,r*10,r*10);
 for(let j=0;j<(level===3?8:5);j++){let a=j*TAU/5+time*(level===3?7:4),points=[];for(let k=0;k<7;k++){let angle=a+k*.32,rr=r*(1.05+Math.sin(k*2.1+j+time*17)*.28+k*.18);points.push({x:p.x+Math.cos(angle)*rr,y:p.y+Math.sin(angle)*rr*.85})}line(ctx,points,c.dark,r*.17);line(ctx,points,c.bright,Math.max(.75,r*.065))}
 if(level===3){ctx.strokeStyle='rgba(255,202,95,.8)';ctx.lineWidth=1.8;for(let i=0;i<3;i++){ctx.beginPath();ctx.ellipse(p.x,p.y,r*(1.3+i*.35),r*.43,time*2+i,0,TAU);ctx.stroke()}}
 if(age<.9){let f=age/.9;ctx.globalAlpha=1-f;ctx.strokeStyle=c.bright;ctx.lineWidth=3*(1-f);ctx.beginPath();ctx.arc(p.x,p.y,r*(1+f*6),0,TAU);ctx.stroke()}
 ctx.restore()
}
