// Procedural stadium weather. Rain and snow have depth-scaled motion; wet
// foot contacts throw small world-space droplets and ripples from the turf.
export const WEATHER={
 clear:{label:'Clear',symbol:'',wind:0},
 rain:{label:'Rain',symbol:'RAIN',wind:0},
 snow:{label:'Snow',symbol:'SNOW',wind:0},
 wind:{label:'Wind',symbol:'CROSSWIND →',wind:.11}
};
const frac=x=>x-Math.floor(x),hash=n=>frac(Math.sin(n*127.1+37.3)*43758.5453),clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export class MatchWeather{
 constructor(){this.turf=[];this.splashes=[];this.lastFoot={};this.kind='clear'}
 set(kind){if(this.kind!==kind){this.kind=kind;this.splashes=[];this.lastFoot={}}}
 reset(){this.turf=[];this.splashes=[];this.lastFoot={}}
 splash(p,t,n=10){for(let i=0;i<n;i++){let a=hash(i+t*7)*Math.PI*2,s=.4+hash(i+t*13)*.9;this.splashes.push({p:p.clone(),vx:Math.cos(a)*s,vz:Math.sin(a)*s,vy:.35+hash(i+t*19)*.8,t,life:.25+hash(i+t*5)*.28})}this.splashes=this.splashes.slice(-85)}
 kick(p,t,quality='medium'){
  const n=quality==='low'?8:quality==='medium'?18:quality==='high'?28:42;
  if(this.kind==='rain')this.splash(p,t,n);
  const wet=this.kind==='rain',snow=this.kind==='snow';for(let i=0;i<n;i++){const a=(hash(i+t*9)-.5)*1.85,s=.6+hash(i+t*17)*2.1;this.turf.push({p:p.clone(),vx:Math.sin(a)*s,vz:-Math.cos(a)*s,vy:.45+hash(i+t*5)*1.1,t,life:.27+hash(i+t*13)*.30,size:.012+hash(i+t*3)*.027,color:snow?'#d7e8ea':wet?'#695d35':i%3===0?'#bd9b61':i%3===1?'#638f41':'#355b2b'})}
  this.turf=this.turf.slice(-96)
 }
 contacts(world,t,active){if(this.kind!=='rain'||!active){this.lastFoot={};return}for(let side of ['L','R']){let b=world.kicker?.bones['toe_'+side];if(!b)continue;let p=b.getWorldPosition(b.position.clone()),prev=this.lastFoot[side];if(prev&&t-prev.t<.35&&prev.y>.12&&p.y<.12){p.y=.035;this.splash(p,t,12)}this.lastFoot[side]={y:p.y,t}}}
 draw(ctx,world,t,w,h,active){
  const kind=this.kind;ctx.save();
  if(kind==='rain'||kind==='snow'){const snow=kind==='snow',quality=document.documentElement.dataset.graphics,count=Math.round((snow?96:110)*(quality==='low'?.48:quality==='ultra'?1.35:1));ctx.lineCap='round';
   for(let i=0;i<count;i++){const z=.35+hash(i+201)*.85,speed=(snow?.085:1.14)*z,y=frac(hash(i+100)+t*speed),x=frac(hash(i+900)+t*(snow?.022:.15)*z+Math.sin(t*.6+i)*.009)*w,ty=y*h;
    if(snow){ctx.fillStyle='rgba(234,247,255,'+(.15+.52*z)+')';ctx.beginPath();ctx.arc(x,ty,.65+1.75*z,0,Math.PI*2);ctx.fill()}
    else{ctx.strokeStyle='rgba(197,230,250,'+(.09+.2*z)+')';ctx.lineWidth=.55+z*.6;ctx.beginPath();ctx.moveTo(x,ty);ctx.lineTo(x+7*z,ty+25*z);ctx.stroke()}
   }
  }else if(kind==='wind'){for(let i=0;i<22;i++){let x=frac(hash(i+40)+t*(.14+hash(i+91)*.17))*w,y=hash(i+80)*h;ctx.strokeStyle='rgba(193,222,218,'+(.025+hash(i)*.11)+')';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+16+hash(i)*42,y-2);ctx.stroke()}}
  this.contacts(world,t,active);
  this.splashes=this.splashes.filter(s=>t-s.t<s.life&&t>=s.t);
  for(let s of this.splashes){let age=t-s.t;let p=s.p.clone();p.x+=s.vx*age;p.z+=s.vz*age;p.y=Math.max(.015,s.p.y+s.vy*age-2.9*age*age);let [x,y]=world.project(p.x,p.y,p.z);ctx.fillStyle='rgba(186,228,249,'+(.8*(1-age/s.life))+')';ctx.beginPath();ctx.arc(x,y,1.1,0,Math.PI*2);ctx.fill()}
  this.turf=this.turf.filter(q=>t-q.t<q.life&&t>=q.t);for(const q of this.turf){let age=t-q.t,p=q.p.clone();p.x+=q.vx*age;p.z+=q.vz*age;p.y=Math.max(.01,p.y+q.vy*age-4.9*age*age);let [x,y]=world.project(p.x,p.y,p.z),[xx]=world.project(p.x+q.size,p.y,p.z);ctx.globalAlpha=Math.min(1,(1-age/q.life)*1.4);ctx.fillStyle=q.color;ctx.save();ctx.translate(x,y);ctx.rotate(age*8);ctx.fillRect(-Math.max(.65,Math.abs(xx-x))/2,-.75,Math.max(1.2,Math.abs(xx-x)),1.5);ctx.restore()}
  ctx.restore()
 }
}
