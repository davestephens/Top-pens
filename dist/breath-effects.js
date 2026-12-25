import {breathing} from './striker-idle.js?v=16';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
// Tiny world-space droplets of condensed breath, projected with the camera.
// They leave the mouth on the exhale, then drift and disperse in the cold air.
export class ColdBreath{
 constructor(){this.reset()}
 reset(){this.particles=[];this.lastTime=null;this.carry=0}
 draw(ctx,world,time,{cold=false,emit=false}={}){
  if(!cold){this.reset();return}
  const a=world.strikerBreathAnchor();if(!a){this.reset();return}
  let dt=this.lastTime===null?0:time-this.lastTime;
  if(dt<0||dt>1.25){this.reset();dt=0}
  this.lastTime=time;dt=Math.min(dt,.4);
  const exhale=emit?breathing(time).exhale:0;
  if(exhale>.035){
   this.carry+=dt*24*exhale;
   let count=Math.min(8,Math.floor(this.carry));this.carry-=count;
   while(count--){
    const random=Math.random,position=a.mouth.clone().addScaledVector(a.forward,.018);
    position.x+=(random()-.5)*.026;position.y+=(random()-.5)*.016;
    const velocity=a.forward.clone().multiplyScalar(.56+random()*.18);
    // A light cross-breeze carries the plume out past the silhouette.
    velocity.x+=.36+random()*.21;velocity.y+=.020+random()*.074;
    this.particles.push({position,velocity,age:random()*Math.min(dt,.085),life:1.06+random()*.29,radius:.033+random()*.023,opacity:(.19+random()*.11)*(.52+.48*exhale),spin:random()*6.283})
   }
  }else this.carry=0;
  this.particles=this.particles.filter(p=>p.age+dt<p.life).slice(-34);
  if(!this.particles.length)return;
  const project=p=>world.project(p.x,p.y,p.z),[hx,hy]=project(a.head);
  const [rx,ry]=world.project(a.head.x+.111,a.head.y+.155,a.head.z);
  const headW=Math.max(3,Math.abs(hx-rx)),headH=Math.max(3,Math.abs(hy-ry));
  ctx.save();ctx.globalCompositeOperation='source-over';
  // The camera looks from behind. Don't draw mist through the head.
  ctx.beginPath();ctx.rect(0,0,world.canvas.clientWidth,world.canvas.clientHeight);
  ctx.ellipse(hx,hy,headW,headH,0,0,Math.PI*2);ctx.clip('evenodd');
  for(const p of this.particles){
   p.age+=dt;
   p.velocity.multiplyScalar(Math.exp(-dt*.49));p.velocity.y+=dt*.044;
   p.position.addScaledVector(p.velocity,dt);
   const u=p.age/p.life,[x,y]=project(p.position),r=p.radius+.119*u;
   const [edge]=world.project(p.position.x+r,p.position.y,p.position.z),size=Math.max(1.5,Math.abs(edge-x));
   const distance=Math.hypot((x-hx)/headW,(y-hy)/headH);
   const visible=smooth((distance-.64)/.65);
   const alpha=p.opacity*smooth(u/.16)*(1-smooth((u-.30)/.70))*visible;
   if(alpha<.006||!Number.isFinite(size)||size>150)continue;
   ctx.save();ctx.translate(x,y);ctx.rotate(-.18+.24*Math.sin(p.spin));ctx.scale(1.22,.84);
   const puff=ctx.createRadialGradient(-size*.13,-size*.1,0,0,0,size);
   puff.addColorStop(0,'rgba(231,245,251,'+alpha+')');puff.addColorStop(.36,'rgba(221,239,248,'+alpha*.76+')');puff.addColorStop(.72,'rgba(210,232,244,'+alpha*.26+')');puff.addColorStop(1,'rgba(202,230,244,0)');
   ctx.fillStyle=puff;ctx.fillRect(-size,-size,size*2,size*2);ctx.restore()
  }
  ctx.restore()
 }
}
