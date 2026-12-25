// Original arcade shot model. The timing bands are visible and deterministic:
// green is a good shot, the narrow gold sweet spot is truly perfectly timed.
export const SHOTS = {
  driven:  {label:'DRIVEN', low:.65, high:.85, sweet:.030, minTime:.46, maxTime:.84, spin:.15, lift:.22, speed:[68,126], points:100, desc:'Fast & powerful'},
  finesse: {label:'FINESSE',low:.47, high:.69, sweet:.035, minTime:.65, maxTime:1.01,spin:.18,lift:.34,speed:[43,94],points:155,desc:'Bend around the keeper'},
  knuckle: {label:'KNUCKLEBALL',low:.72,high:.85,sweet:.021,minTime:.50,maxTime:.90,spin:0,lift:.24,speed:[67,132],points:195,desc:'Low spin · subtle late swerve'},
  panenka: {label:'PANENKA',low:.32, high:.53, sweet:.034, minTime:.92, maxTime:1.28,spin:.045,lift:.78,speed:[27,57],points:250,desc:'Chip a committed keeper'}
};
export const KEEPER_TYPES = {
  gambler:{name:'THE GAMBLER',hint:'Guesses early. Chip the middle.',idle:.18,shirt:0xfab729,trim:0x263957,scale:1,read:.36,delay:.105,duration:.39,range:.89,reach:1},
  wall:{name:'THE WALL',hint:'Holds the middle. Pick a corner.',idle:.075,shirt:0x72ca73,trim:0x153d31,scale:1.03,read:.48,delay:.23,duration:.44,range:.63,reach:1.06},
  veteran:{name:'THE VETERAN',hint:'Waits for contact. Beat him with pace.',idle:.13,shirt:0xc452a4,trim:0x381c42,scale:1,read:.76,delay:.33,duration:.42,range:.79,reach:1.02},
  giant:{name:'THE GIANT',hint:'Huge reach. Hit it low.',idle:.11,shirt:0xf26641,trim:0x412622,scale:1.15,read:.60,delay:.24,duration:.45,range:.77,reach:1.14},
  showman:{name:'THE SHOWMAN',hint:'Feints and shuffles. Keep your nerve.',idle:.28,shirt:0x40d4df,trim:0x143941,scale:1,read:.27,delay:.155,duration:.40,range:.83,reach:.98},
  analyst:{name:'THE ANALYST',hint:'Learns your shooting habits. Mix it up.',idle:.15,shirt:0xa1a2f5,trim:0x37305e,scale:1.01,read:.60,delay:.19,duration:.36,range:.86,reach:1.04}
};
const ORDER=Object.keys(KEEPER_TYPES);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
const sign=(x,fallback=1)=>Math.sign(x)||fallback;
export const FIRE_THRESHOLD=5,FIRE_BONUS=75;
// A fireball cuts the actual flight time as well as increasing the speed
// readout. Keep the Panenka recognisably a high, slower chip.
export const FIRE_PACE={driven:1.42,finesse:1.39,panenka:1.17,knuckle:1.46};
export const HEAT=[
 {label:'BUILD HEAT',threshold:0,pace:1,bonus:0,color:'#e7ff58',time:0,curve:1},
 {label:'ON FIRE',threshold:5,pace:1,bonus:75,color:'#ffbb4c',time:2,curve:1},
 {label:'OVERDRIVE',threshold:10,pace:1.18,bonus:155,color:'#7bdeff',time:3,curve:1.22},
 {label:'UNSTOPPABLE',threshold:15,pace:1.38,bonus:300,color:'#f7b4ff',time:4,curve:1.37}
];
export const heatLevel=streak=>streak>=15?3:streak>=10?2:streak>=5?1:0;
export const isOnFire=streak=>heatLevel(streak)>0;
export function keeperLevel(goals,streak=0){return Math.min(5,1+Math.floor(Math.max(goals,streak*1.3)/4))}
export function keeperKind(attempts){return ORDER[attempts%ORDER.length]}
export function shotHistory(history){
  if(!history.length)return {bias:0,height:.52,confidence:0,count:0};
  const recent=history.slice(-5);let w=0,x=0,y=0;
  for(let i=0;i<recent.length;i++){const weight=i+1;w+=weight;x+=clamp(recent[i].x,-1,1)*weight;y+=clamp(recent[i].y,0,1)*weight}
  return {bias:x/w,height:y/w,confidence:Math.min(1,recent.length/3)*Math.abs(x/w),count:recent.length};
}
export function powerQuality(type,power){
 const c=SHOTS[type],mid=(c.low+c.high)/2,p=clamp(power,.10,1);
 return p>c.high?'over':p<c.low?'weak':Math.abs(p-mid)<=c.sweet?'perfect':'clean';
}
export function chargePower(seconds){return clamp(.10+seconds/1.48*.90,.10,1)}
export function makeShot({aim,power,curve,type,hot=false,heat=hot?1:0,wind=0}){
  heat=clamp(Math.floor(heat),0,3);hot=heat>0;const tier=HEAT[heat];
  const s=SHOTS[type],p=clamp(power,.10,1),c=type==='panenka'||type==='knuckle'?0:clamp(curve,-1,1),quality=powerQuality(type,p);
  const midpoint=(s.low+s.high)*.5,over=Math.max(0,p-s.high),under=Math.max(0,s.low-p);
  const accuracy=1-clamp(Math.abs(p-midpoint)/((s.high-s.low)*.5),0,1),sweet=quality==='perfect';
  // Good timing gives a tighter line and more controlled spin. A sweet strike
  // reaches the net faster; under/over-charging remains predictable, not random.
  const banana=type==='finesse'&&Math.abs(c)>=.80&&(quality==='perfect'||quality==='clean');
  // A spinning football curves progressively in one direction (Magnus
  // force). Cap the extra displacement to roughly a metre over 11 m.
  // Banana is a continuous reward for high spin, not a second hook.
  const curlStrength=Math.abs(c),extra=type==='finesse'?1+.14*smooth(clamp((curlStrength-.65)/.35,0,1)):1;
  const bend=c*s.spin*tier.curve*(.78+p*.3)*(quality==='weak'?.78:quality==='over'?1.07:1)*extra;
  // An unstable low-spin wake makes a football wander by centimetres, not
  // swing from side to side across the goal. Timing limits the disturbance.
  const knuckle=type==='knuckle',phase=(aim.x*2.4+aim.y*3.2+p*5.1)*Math.PI,
   wobble=knuckle?(sweet?.023:quality==='clean'?.032:.042):0,
   knuckleDrift=knuckle?Math.sin(phase)*wobble*.68:0;
  const surge=hot&&sweet&&type!=='panenka';
  const surgePace=surge?1+heat*.065:1;
  const drift=wind*(type==='panenka'?1.35:type==='finesse'?1:.65)/(hot?tier.pace:1);
  const x=aim.x+bend+drift+knuckleDrift;
  const y=aim.y+(knuckle?(sweet?-.018:-.035):0)+(p-midpoint)*.06+over*(type==='panenka'?3.4:3.20)-under*(type==='panenka'?1.35:1.25);
  const pace=(sweet?(type==='driven'?1.13:type==='knuckle'?1.10:type==='finesse'?1.075:1.025):1)*(hot?FIRE_PACE[type]*(type==='panenka'?1+(tier.pace-1)*.5:tier.pace):1)*surgePace;
  return {x,y,bend,knuckleDrift,banana,knuckle,wobble,phase,surge,aimX:aim.x,aimY:aim.y,power:p,curve:c,type,quality,accuracy,hot,heat,wind:drift,curveBoost:tier.curve,travel:mix(s.maxTime,s.minTime,p)/pace,
    lift:s.lift+p*.10+(sweet&&type==='panenka'?.055:0),speed:Math.round(mix(s.speed[0],s.speed[1],p)*pace),weak:under>.27,spin:knuckle?.17:c*6.5+(c>=0?1:-1)*1.8};
}
// Every plan is sampled only at the moment the foot strikes the ball. Reading
// the player means judging visible body angle, not moving before contact.
// Veteran reads the projected line late; the analyst relies on real history.
export function planKeeper({kind,base,shot,goals=0,streak=0,history=[],random=Math.random}){
 const c=KEEPER_TYPES[kind],level=keeperLevel(goals,streak),d=(level-1)/4,h=shotHistory(history),rnd=()=>random();
 const noise=()=> (rnd()-.5)*(.42-.20*d);
 let read=rnd()<c.read+.15*d, prediction=read?shot.aimX+noise():(rnd()-.5)*1.65,dy=read?shot.aimY+noise()*.55:.35+rnd()*.32;
 let delay=c.delay-.055*d+(rnd()-.5)*.045,range=c.range+.08*d,duration=c.duration-.05*d,force=false;
 if(kind==='gambler'){
  force=true;prediction=sign(read&&Math.abs(shot.aimX-base)>.12?shot.aimX-base:rnd()-.5)*.98;
  dy=.47+(rnd()-.5)*.18;
 }
 if(kind==='wall'){
  if(Math.abs(prediction-base)<.42||rnd()<.33)prediction=base;
  dy=read?clamp(shot.aimY,.24,.73):.50;
 }
 if(kind==='veteran'){
  // Observation after a deliberately longer reaction delay: notices actual curve.
  prediction=read?shot.x+noise()*.32:prediction;
  dy=read?shot.y+noise()*.25:dy;
  delay+=.035;range=.79+.065*d;
 }
 if(kind==='giant'){
  if(shot.aimY<.30){delay+=.12;duration+=.06;dy=Math.max(.38,dy)}
  else dy=clamp(dy+.08,.40,.86);
 }
 if(kind==='showman'){
  force=true;prediction=read?shot.aimX+noise()*.7:sign(rnd()-.5)*.96;
  dy=clamp(dy+.03,.28,.78);
 }
 if(shot.knuckle&&kind!=='gambler'){prediction+=Math.sin(shot.phase+1.2)*shot.wobble*.78;delay+=.022;dy+=Math.cos(shot.phase)*.018}
 if(kind==='analyst'&&h.count>=2){
  let weight=clamp(.30+h.confidence*.62,.30,.88);
  prediction=mix(prediction,h.bias,weight)+noise()*.25;dy=mix(dy,h.height,weight*.65);
  delay-=h.confidence*.06;
 }
 prediction=clamp(prediction,-.92,.92);
 let dir=Math.abs(prediction-base)<(kind==='wall'?.25:.16)&&!force?0:sign(prediction-base,rnd()<.5?-1:1);
 let go=dir===0?base:clamp(base+dir*Math.min(range,Math.max(force?.65:.30,Math.abs(prediction-base)+.05)),-.90,.90);
 // Central high balls can trigger a vertical reach rather than a sideways dive.
 const vertical=!dir&&dy>.69&&kind!=='wall';
 return {base,dir,go,dy:clamp(dy,.24,.85),delay:clamp(delay,.075,.43),duration:clamp(duration,.25,.52),vertical,reach:c.reach,lowWeak:kind==='giant',kind,level,age:0,jump:0,landedSound:false};
}
export function keeperMotion(k,t){
 const engaged=!!(k.dir||k.vertical||k.crouch),age=engaged?Math.max(0,t-k.delay):0,f=engaged?clamp(age/k.duration,0,1):0,landing=clamp((age-k.duration-.18)/.30,0,1);
 const ease=1-Math.pow(1-f,3),y=mix(mix(.42,k.dy,smooth(f)),k.dir?.17:.42,landing);
 return {x:mix(k.base,k.go,ease),y,f,age,dir:k.dir,vertical:k.vertical,crouch:k.crouch,dy:k.dy,manual:k.manual,committed:k.committed,commitAt:k.commitAt,duration:k.duration,landing,reach:k.reach||1,lowWeak:k.lowWeak};
}
export function scoreShot(shot,target,streak){
  const accurate=Math.hypot((shot.x-target.x)*.83,(shot.y-target.y)*1.05)<.14;
  const top=Math.abs(shot.x)>.73&&shot.y>.70;
  const multiplier=Math.min(4,1+Math.floor(streak/3));
  const technique=shot.type==='panenka'&&shot.committed?250:shot.type==='panenka'?110:SHOTS[shot.type].points;
  const timing=shot.quality==='perfect'?85:shot.quality==='clean'?35:0,fireBonus=HEAT[shot.heat??(shot.hot?1:0)].bonus;
  const points=(technique+timing+(accurate?125:0)+(top?45:0)+(shot.banana?75:shot.type==='finesse'&&Math.abs(shot.curve)>.55?40:0)+(shot.knuckle&&shot.quality==='perfect'?45:0)+(shot.surge?shot.heat*45:0)+fireBonus)*multiplier;
  // Bonuses stack; the fire bonus applies to a ball that was already alight.
  const timeBonus=3+(accurate?2:0)+HEAT[shot.heat??(shot.hot?1:0)].time;
  return {points,accurate,top,multiplier,fireBonus,timing,timeBonus};
}
export function goalOutcome(a,k){
  if(a.weak&&a.y<.16)return 'short';
  const wood=(Math.abs(Math.abs(a.x)-1)<.038&&a.y>=-.02&&a.y<=1.04)||(Math.abs(a.y-1)<.045&&Math.abs(a.x)<1.03);
  if(wood)return 'wood';
  if(Math.abs(a.x)>1||a.y>1||a.y<-.035)return 'miss';
  const reach=k.reach||1,diving=k.f>.16&&!!k.dir,vertical=k.f>.16&&k.vertical,crouch=k.f>.16&&k.crouch;
  let rx=(diving?.205:vertical?.18:crouch?.20:.155)*reach,ry=(diving?.245:vertical?.35:crouch?.23:.38)*reach;
  if(k.manual&&k.committed){
    const extension=.48+.52*smooth(k.f),recovery=1-.85*clamp((k.age-k.duration-.20)/.34,0,1);
    rx=(diving?.275:vertical?.25:.23)*extension*recovery;
    ry=(diving?.32:vertical?.34:.27)*extension*recovery;
  }
  // At fireball pace a keeper who has only just left the ground cannot
  // magically use the full reach of a completed dive. His body still blocks
  // a straight shot and a correctly anticipated, fully stretched save counts.
  if(a.hot&&a.type!=='panenka'&&(diving||vertical)){
    const extension=(.70-(a.heat-1||0)*.065)+(.30+(a.heat-1||0)*.035)*smooth(k.f);
    rx*=extension;ry*=extension;
  }
  if(a.surge&&diving){rx*=1-.045*a.heat;ry*=1-.045*a.heat}
  if(k.lowWeak&&a.y<.30){rx*=.78;ry*=.76}
  const center=k.x+(diving?k.dir*.065*k.f:0);
  const saved=((a.x-center)/rx)**2+((a.y-k.y)/ry)**2<1
     || (!diving&&!vertical&&!crouch&&(!k.manual||!k.committed)&&Math.abs(a.x-k.x)<.13*reach&&a.y<.78*reach&&(!k.lowWeak||a.y>.14));
  return saved?'save':'goal'
}

export function saveDetails(a,k){
 const near=Math.abs(a.x-k.x),kind=a.y<.17&&near<.18?'foot':!k.dir&&near<.16&&a.y<.81?'catch':a.y>.73||near>.19?'tip':'parry';
 return {kind,x:a.x,y:a.y,side:Math.sign(a.x-k.x)||k.dir||1};
}

export function shotPath(a,u,goalWidth=7.32,goalHeight=2.44,r=.11){
 u=clamp(u,0,1);
 const wave=Math.sin(Math.PI*u),half=goalWidth*.5;
 // Decompose the actual landing point into initial aim, spin, wind and
 // wake drift. Quadratic displacement curves continuously towards the
 // landing point, with no sign-changing hook or overcorrection.
 const lateral=(a.bend??0)+(a.wind||0)+(a.knuckleDrift||0);
 const baseX=(a.x-lateral)*half*u+lateral*half*u*u;
 // A single, modest wake deflection developing late in flight. The
 // envelope is zero at both endpoints and smooth at the initial strike.
 const flutter=a.knuckle?(a.wobble||0)*half*(6.75*u*u*(1-u))*Math.sin(a.phase+Math.PI*1.1*u):0;
 // For both specials use a shallow, gravity-shaped parabola. A low-spin
 // strike falls a little more sharply late on rather than floating up/down.
 const ballistic=a.type==='finesse'||a.knuckle;
 const arc=ballistic?clamp(4.905*(a.travel||.65)**2,.26,2.6)*u*(1-u):wave*(a.lift||.25)*2.85;
 const lateDip=a.knuckle?-.075*6.75*u*u*(1-u)*u:0;
 return [baseX+flutter,Math.max(r,mix(r,a.y*goalHeight,u)+arc+lateDip),
  mix(11,a.weak&&a.y<.16?2.5:0,u)];
}
