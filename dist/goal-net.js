// Goal finishing uses a small, deterministic physics simulation. It runs only
// when a goal is scored; the scoring/keeper checks remain at the goal line.
import * as T from './vendor/three.module.js';
import {GOAL,R} from './world.js';
const W=GOAL.w/2,H=GOAL.h,BACK=2,TOP_DEPTH=1.64,SLOPE=(BACK-TOP_DEPTH)/H;
const BACK_NORM=Math.hypot(1,SLOPE),DT=1/240,DURATION=1.12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const backZ=y=>-BACK+SLOPE*y;
const planes=[
 {id:'back',n:[0,SLOPE/BACK_NORM,-1/BACK_NORM],distance:p=>(p[2]-backZ(p[1]))/BACK_NORM},
 {id:'left',n:[-1,0,0],distance:p=>W+p[0]},
 {id:'right',n:[1,0,0],distance:p=>W-p[0]},
 {id:'roof',n:[0,1,0],distance:p=>H-p[1]}
];
// A spring/damper reacts against the ball when it stretches the net. The
// rendered mesh uses the recorded impact positions and compression.
export function simulateGoalFinish(start,velocity,{hot=false}={}){
 let p=start.slice(),v=velocity.slice(),frames=[],events=[],active={};
 function record(t){
  let pressing=[];
  for(const plane of planes){
   let distance=plane.distance(p),depth=Math.max(0,R-distance);
   if(depth>.0005)pressing.push({id:plane.id,depth,n:plane.n,point:p.map((q,i)=>q+plane.n[i]*distance)});
  }
  frames.push({p:p.slice(),v:v.slice(),pressing});
 }
 record(0);
 for(let frame=1;frame<=Math.ceil(DURATION/DT);frame++){
  const t=frame*DT;v[1]-=9.81*DT;
  for(const plane of planes){
   if(p[2]>-R*.4&&plane.id!=='back')continue;
   const distance=plane.distance(p),depth=R-distance,speed=dot(v,plane.n);
   if(depth>0){
    if(!active[plane.id]&&speed>.35){
     const point=p.map((q,i)=>q+distance*plane.n[i]);point[0]=clamp(point[0],-W,W);point[1]=clamp(point[1],.025,H);point[2]=clamp(point[2],-BACK,0);
     events.push({id:plane.id,t,point,n:plane.n,strength:clamp(speed*.029,.12,hot?.97:.62),hot});
    }
    active[plane.id]=true;
    let load=Math.max(0,510*depth+30*speed);
    for(let i=0;i<3;i++)v[i]-=(plane.n[i]*load+(v[i]-plane.n[i]*speed)*7.5)*DT;
   }else active[plane.id]=false;
  }
  for(let i=0;i<3;i++)p[i]+=v[i]*DT;
  // Turf friction and a low, damped bounce let the ball drop and roll out of
  // the mesh instead of hanging in mid-air or sailing through it.
  if(p[1]<R){p[1]=R;v[1]=v[1]<-.45?-v[1]*.20:0;if(Math.abs(v[1])<.30)v[1]=0;v[0]*=Math.exp(-5.2*DT);v[2]*=Math.exp(-5.2*DT)}
  if(p[2]>-R*.7&&t>.15){p[2]=-R*.7;v[2]=Math.min(0,v[2])}
  record(t);
 }
 return {frames,events};
}
export function sampleGoalFinish(finish,t){
 const frame=clamp(t/DT,0,finish.frames.length-1),i=Math.floor(frame),u=frame-i,a=finish.frames[i],b=finish.frames[Math.min(i+1,finish.frames.length-1)];
 return {p:a.p.map((x,j)=>lerp(x,b.p[j],u)),v:a.v.map((x,j)=>lerp(x,b.v[j],u)),pressing:(u<.5?a:b).pressing};
}
// Each panel is segmented at its actual knots, so the strings flex, stretch
// and share matching edges rather than moving the entire net as one sheet.
const PANELS=[
 {u:48,v:16,p:(u,v)=>[-W+2*W*u,H*v,backZ(H*v)]},
 {u:48,v:12,p:(u,v)=>[-W+2*W*u,H,-TOP_DEPTH*v]},
 ...[-1,1].map(side=>({u:12,v:16,p:(u,v)=>[side*W,H*v,backZ(H*v)*u]}))
];
function makeLines(detailed){
 const a=[];
 function line(p,q){a.push(...p,...q)}
 for(const panel of PANELS){
  for(let i=0;i<=panel.u;i++){
   if(detailed)for(let j=0;j<panel.v;j++)line(panel.p(i/panel.u,j/panel.v),panel.p(i/panel.u,(j+1)/panel.v));
   else line(panel.p(i/panel.u,0),panel.p(i/panel.u,1));
  }
  for(let j=0;j<=panel.v;j++){
   if(detailed)for(let i=0;i<panel.u;i++)line(panel.p(i/panel.u,j/panel.v),panel.p((i+1)/panel.u,j/panel.v));
   else line(panel.p(0,j/panel.v),panel.p(1,j/panel.v));
  }
 }
 const g=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(a,3);
 g.setAttribute('position',pos);
 if(detailed)pos.setUsage(T.DynamicDrawUsage);
 const m=new T.LineBasicMaterial({color:0xe5ecdf,transparent:true,opacity:.77,depthWrite:false});
 const o=new T.LineSegments(g,m);o.frustumCulled=false;
 return {object:o,base:Float32Array.from(a),position:pos};
}
export class RippleNet{
 constructor(scene,renderer){
  this.rest=makeLines(false);this.flex=makeLines(true);this.renderer=renderer;
  this.flex.object.userData.live=true;this.flex.object.visible=false;
  scene.add(this.rest.object,this.flex.object);this.active=false;
 }
 setActive(active){
  if(active===this.active)return;this.active=active;
  this.rest.object.visible=!active;this.flex.object.visible=active;
  // SoftwareRenderer caches the static scene. Invalidate only on transition.
  if(this.renderer.isSoftware)this.renderer.lastView=null;
 }
 update(finish,time,pressing=[]){
  const events=finish?.events.filter(e=>time>=e.t&&time-e.t<1.05)||[];
  if(!events.length){this.setActive(false);return}
  this.setActive(true);
  const {base,position}=this.flex,buf=position.array;
  const fade=1-smooth((time-.84)/.16);
  for(let i=0;i<base.length;i+=3){
   const x=base[i],y=base[i+1],z=base[i+2];
   // The front frame, turf line and rear stanchions hold the mesh in place.
   const edge=smooth(y/.22)*smooth(-z/.30)*(1-.93*Math.exp(-Math.pow((W-Math.abs(x))/.09,2))*smooth((-z-1.25)/.5));
   let dx=0,dy=0,dz=0;
   for(const e of events){
    const rx=x-e.point[0],ry=y-e.point[1],rz=z-e.point[2],d=Math.hypot(rx,ry,rz);
    const localTime=time-e.t-d/6.3;
    if(localTime<0||d>4.5)continue;
    // A travelling, damped tensile wave radiates from the point of contact.
    let pulse=e.strength*(e.hot?1.86:1.54)*Math.sin(localTime*(e.hot?17:15))*Math.exp(-(e.hot?3.8:4.6)*localTime-d*.64);
    const n=e.n;dx+=pulse*n[0];dy+=pulse*n[1];dz+=pulse*n[2];
    // In-plane tension pulls neighbouring knots inwards, visibly rippling
    // the mesh even when seen almost directly from behind the player.
    const pull=.23*pulse/(d+.30),along=rx*n[0]+ry*n[1]+rz*n[2];
    dx-=pull*(rx-along*n[0]);
    dy-=pull*(ry-along*n[1]);
    dz-=pull*(rz-along*n[2]);
   }
   // The mesh immediately surrounding the trapped ball follows its physical
   // compression; when the ball releases, the propagating wave remains.
   for(const p of pressing){
    const d=Math.hypot(x-p.point[0],y-p.point[1],z-p.point[2]);
    if(d>1.2)continue;
    const desired=p.depth*Math.exp(-d*d/(.17+p.depth*.7));
    const extra=Math.max(0,desired-dx*p.n[0]-dy*p.n[1]-dz*p.n[2]);
    dx+=extra*p.n[0];dy+=extra*p.n[1];dz+=extra*p.n[2];
   }
   const w=edge*fade;
   buf[i]=x+dx*w;buf[i+1]=y+dy*w;buf[i+2]=z+dz*w;
  }
  position.needsUpdate=true;
 }
}
