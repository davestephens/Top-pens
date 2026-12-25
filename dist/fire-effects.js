// Original world-projected fireball VFX. The wake follows the *actual* shot
// path, not a straight screen-space line, so even a curling shot leaves an arc.
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
function projected(world,p){
 const [x,y]=world.project(p.x,p.y,p.z);
 const [rx,ry]=world.project(p.x+.115,p.y+.115,p.z);
 return {x,y,r:clamp(Math.max(Math.abs(rx-x),Math.abs(ry-y)),2.8,38)};
}
function glow(ctx,x,y,r,alpha){
 const gradient=ctx.createRadialGradient(x,y,r*.40,x,y,r*3.1);
 gradient.addColorStop(0,'rgba(255,174,49,0)');
 gradient.addColorStop(.32,'rgba(255,207,76,'+(.35*alpha)+')');
 gradient.addColorStop(.55,'rgba(255,87,7,'+(.30*alpha)+')');
 gradient.addColorStop(1,'rgba(255,42,0,0)');
 ctx.fillStyle=gradient;ctx.fillRect(x-r*3.2,y-r*3.2,r*6.4,r*6.4);
}
function drawWake(ctx,world,shot,time,fade){
 const u=clamp(shot.t/shot.travel,0,1);
 if(u<.015||fade<=.015)return null;
 // Extend the streak through most of the recent trajectory. A tapered
 // continuous ribbon avoids the old row-of-orange-blobs appearance.
 const tail=Math.max(0,u-(shot.type==='panenka'?.43:.72)),nodes=[];let N=20;
 for(let i=0;i<=N;i++){
  let f=i/N,p=world.ballPoint(shot,mix(tail,u,f)),v=projected(world,p);
  // On the close replay angle part of the wake may lie behind the
  // camera. Only project visible depth; avoid a ribbon crossing infinity.
  const depth=p.clone().applyMatrix4(world.camera.matrixWorldInverse).z;
  if(!Number.isFinite(v.x+v.y+v.r)||depth>-.8||Math.abs(v.x)>world.canvas.clientWidth*3||Math.abs(v.y)>world.canvas.clientHeight*3)continue;
  nodes.push({...v,f});
 }
 N=nodes.length-1;if(N<1)return null;nodes.forEach((n,i)=>n.f=i/N);
 const first=nodes[0],last=nodes[N];
 if(Math.hypot(last.x-first.x,last.y-first.y)<3)return null;
 for(let i=0;i<=N;i++){
  const a=nodes[Math.max(0,i-1)],b=nodes[Math.min(N,i+1)],dx=b.x-a.x,dy=b.y-a.y,d=Math.max(.001,Math.hypot(dx,dy));
  nodes[i].nx=-dy/d;nodes[i].ny=dx/d;
 }
 // The soft outside, vivid saturated flame body and narrow incandescent
 // centre are separate tapered ribbons. The tail dissipates into the pitch.
 function ribbon(width,colors,wiggle){
  const gradient=ctx.createLinearGradient(first.x,first.y,last.x,last.y);
  colors.forEach(([stop,color])=>gradient.addColorStop(stop,color));
  ctx.fillStyle=gradient;
  ctx.beginPath();
  for(let side of [1,-1]){
   for(let i=0;i<=N;i++){
    const n=nodes[side===1?i:N-i],f=n.f,
      rad=n.r*width*Math.pow(f,.59)*(.95+.10*Math.sin(f*18-time*29+side*2.1)*wiggle),
      x=n.x+n.nx*side*rad,y=n.y+n.ny*side*rad;
    if(i===0&&side===1)ctx.moveTo(x,y);else ctx.lineTo(x,y);
   }
  }
  ctx.closePath();ctx.fill();
 }
 ctx.save();ctx.globalAlpha=fade;ctx.globalCompositeOperation='source-over';
 ribbon(2.8,[[0,'rgba(238,36,0,0)'],[.32,'rgba(255,42,0,.17)'],[.7,'rgba(255,58,0,.34)'],[1,'rgba(255,92,8,.24)']],1);
 ribbon(1.48,[[0,'rgba(255,48,5,0)'],[.22,'rgba(255,72,6,.64)'],[.61,'rgba(255,119,12,.92)'],[1,'rgba(255,209,64,.92)']],1);
 ctx.globalCompositeOperation='lighter';
 ribbon(.58,[[0,'rgba(255,100,4,0)'],[.25,'rgba(255,175,29,.62)'],[.72,'rgba(255,225,95,.94)'],[1,'rgba(255,246,185,.91)']],.7);
 // Offset velocity streaks, with a luminous head and fading tail.
 for(let i=0;i<13;i++){
  const v=(i*.071+time*(shot.type==='panenka'?1.08:2.7))%1,j=Math.floor(v*N);
  const b=nodes[j],a=nodes[Math.max(0,j-4-i%3)],side=i%2===0?1:-1,offset=side*b.r*(1.35+(i%4)*.68);
  if(j<2)continue;
  const x0=a.x+a.nx*offset*.78,y0=a.y+a.ny*offset*.78,x1=b.x+b.nx*offset,y1=b.y+b.ny*offset;
  if(Math.hypot(x1-x0,y1-y0)<1)continue;
  const gradient=ctx.createLinearGradient(x0,y0,x1,y1);
  gradient.addColorStop(0,'rgba(255,100,12,0)');gradient.addColorStop(1,'rgba(255,222,137,.88)');
  ctx.strokeStyle=gradient;ctx.lineWidth=Math.max(1,b.r*(i%3===0?.16:.085));ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
 }
 // Small glowing embers peel away from the moving wake, not a goal explosion.
 for(let i=0;i<18;i++){
  const f=(i*.061+time*1.8)%1,n=nodes[Math.floor(f*N)],side=i%2===0?1:-1;
  const spread=n.r*(.9+(1-f)*2.8),x=n.x+n.nx*spread*side,y=n.y+n.ny*spread*side-(1-f)*n.r*.5;
  ctx.fillStyle='rgba(255,185,55,'+(.22+.66*f)+')';ctx.beginPath();ctx.arc(x,y,Math.max(.65,n.r*(.055+.045*f)),0,TAU);ctx.fill();
 }
 ctx.restore();
 return {dx:last.x-nodes[Math.max(0,N-2)].x,dy:last.y-nodes[Math.max(0,N-2)].y};
}
function drawIgnition(ctx,x,y,r,age){
 if(!(age>=0&&age<.9))return;
 const t=clamp(age/.9,0,1),fade=1-t,rad=r*(1.1+t*4.2);
 const blast=ctx.createRadialGradient(x,y,0,x,y,rad);
 blast.addColorStop(0,'rgba(255,237,156,'+(.28*fade)+')');
 blast.addColorStop(.42,'rgba(255,152,20,'+(.55*fade)+')');blast.addColorStop(1,'rgba(255,83,0,0)');
 ctx.fillStyle=blast;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
 ctx.strokeStyle='rgba(255,204,74,'+(.80*fade)+')';ctx.lineWidth=Math.max(.8,r*.14*fade);ctx.beginPath();ctx.ellipse(x,y,rad,rad*.88,0,0,TAU);ctx.stroke();
 for(let i=0;i<15;i++){
  const angle=i*TAU/15+.32,dist=r*(1.1+t*(2.7+(i%4)*.32)),xx=x+Math.cos(angle)*dist,yy=y+Math.sin(angle)*dist-t*r*.8;
  ctx.fillStyle='rgba(255,191,63,'+(.78*fade)+')';ctx.beginPath();ctx.arc(xx,yy,Math.max(.6,r*.12*fade),0,TAU);ctx.fill()
 }
}
export function drawFireBall(ctx,world,ball,shot,time,ignitionAge=Infinity){
 const {x,y,r}=projected(world,ball.p);if(!Number.isFinite(x+y+r))return;
 let motion=null;
 // Leave the wake momentarily visible as the ball arrives and strikes the
 // net; the shot itself has already completed and the trail is purely visual.
 if(shot&&shot.t>0&&(shot.impact||0)<.19){
  const impact=shot.impact||0;motion=drawWake(ctx,world,shot,time,clamp(1-impact/.19,0,1));
 }
 ctx.save();ctx.globalCompositeOperation='lighter';
 glow(ctx,x,y,r,1);
 const speed=Math.hypot(motion?.dx||0,motion?.dy||0),backX=speed>1?-motion.dx/speed:0,backY=speed>1?-motion.dy/speed:-1;
 // Shaped tongues stream in the direction opposite flight. At rest the
 // flame rises upwards; the passing ball has a much sharper comet shape.
 const lean=motion?.dx!==undefined?1.15:.70;
 for(let i=0;i<9;i++){
  const a=i*TAU/9+Math.sin(time*12+i*2.1)*.23,dx=Math.cos(a),dy=Math.sin(a),
    l=r*(1.14+.48*(.5+.5*Math.sin(time*21+i*2.7))),drag=r*lean*(.7+.65*Math.sin(time*11+i)**2),
    x0=x+dx*r*.78,y0=y+dy*r*.78,xt=x+dx*l+backX*drag,yt=y+dy*l+backY*drag;
  const flame=ctx.createLinearGradient(x0,y0,xt,yt);flame.addColorStop(0,'rgba(255,242,162,.73)');flame.addColorStop(.38,'rgba(255,139,15,.82)');flame.addColorStop(1,'rgba(244,47,0,0)');
  ctx.fillStyle=flame;ctx.beginPath();ctx.moveTo(x0-dy*r*.27,y0+dx*r*.27);
  ctx.quadraticCurveTo(x+dx*r*1.5-dy*r*.36+backX*drag*.4,y+dy*r*1.5+dx*r*.36+backY*drag*.4,xt,yt);
  ctx.quadraticCurveTo(x+dx*r*1.26+dy*r*.32+backX*drag*.24,y+dy*r*1.26-dx*r*.32+backY*drag*.24,x0+dy*r*.27,y0-dx*r*.27);
  ctx.closePath();ctx.fill();
 }
 for(let i=0;i<7;i++){const f=(time*(.85+i*.035)+i*.143)%1,a=i*2.4+time*.3;ctx.fillStyle='rgba(255,180,52,'+(.70*(1-f))+')';ctx.beginPath();ctx.arc(x+Math.cos(a)*r*(1+f)+backX*r*f*2.4,y+Math.sin(a)*r*(1+f)+backY*r*f*2.4,Math.max(.6,r*.095*(1-f)),0,TAU);ctx.fill()}
 if(!shot)drawIgnition(ctx,x,y,r,ignitionAge);
 ctx.restore();
}
