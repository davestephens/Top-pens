import {PenaltyWorld} from './penalty-world.js?v=21';
import {QUALITY,VENUES,qualityFor} from './graphics-config.js?v=21';
const RUNUP_TIMES={driven:1.42,finesse:1.08,panenka:.93,knuckle:1.29};
import {SHOTS,KEEPER_TYPES,chargePower,makeShot,scoreShot,goalOutcome,powerQuality,keeperKind,keeperLevel,planKeeper,keeperMotion,saveDetails,shotHistory,isOnFire,FIRE_THRESHOLD,HEAT,heatLevel} from './shot-engine.js?v=20';
import {HUMAN_KEEPER,READY_TIME,moveKeeper,humanPlan,standingPlan,keeperTiming} from './keeper-play.js?v=18';
import {drawSpecial} from './special-effects.js?v=20';
import {drawHeat} from './heat-effects.js?v=17';
import {MODES,dayKey,hashSeed,stream,targetFor,countGoals,shootoutResult,bestKey,cpuChoice,pressureScenario} from './match-modes.js?v=19';
import {WEATHER,MatchWeather} from './weather.js?v=21';
const weatherFX=new MatchWeather();
import {ColdBreath} from './breath-effects.js?v=16';
const coldBreath=new ColdBreath();
const $=id=>document.getElementById(id), canvas=$('pitch'), ctx=canvas.getContext('2d',{alpha:true});
// A real startup progress meter: readiness is reported by each required asset.
const bootStarted=performance.now(), bootLoaded=new Set(), bootItems=['striker','contact','keeper','stadium'];let bootFailed=false,bootFinished=false;
function bootProgress(key,failed=false){
  if(bootFinished||bootFailed)return;
  if(failed){bootFailed=true;$('bootPhase').textContent='Game assets could not load';$('bootRetry').hidden=false;return}
  bootLoaded.add(key);
  const percent=Math.round(bootLoaded.size/bootItems.length*100);
  $('bootFill').style.width=percent+'%';$('bootTrack').setAttribute('aria-valuenow',String(percent));$('bootPercent').textContent=percent+'%';
  const pending=bootItems.find(item=>!bootLoaded.has(item));$('bootPhase').textContent=pending==='stadium'?'Loading stadium…':pending==='striker'?'Loading imported footballers…':pending==='contact'?'Loading authentic shot animations…':pending==='keeper'?'Fitting goalkeeper gear…':'Ready to play';
  if(!pending){
    bootFinished=true;
    setTimeout(()=>{
      $('bootScreen').classList.add('is-finished');$('app').inert=false;
      setTimeout(()=>{$('bootScreen').hidden=true},440);
    },Math.max(300,1050-(performance.now()-bootStarted)));
  }
}
$('bootRetry').onclick=()=>location.reload();
setTimeout(()=>{if(!bootFinished&&!bootFailed){$('bootPhase').textContent='Loading is taking longer than expected';$('bootRetry').hidden=false}},14000);
const TAU=Math.PI*2, clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t, smooth=t=>t*t*(3-2*t), ease=t=>1-Math.pow(1-t,3);
const query=new URLSearchParams(location.search), challengeScore=Math.max(0,Math.min(1000000,Number(query.get('beat'))||0)), challengeName=(query.get('by')||'RIVAL').slice(0,24);
const initialDate=/^\d{4}-\d{2}-\d{2}$/.test(query.get('day')||'')?query.get('day'):dayKey();
const linkedSeed=Number(query.get('seed'))>>>0,baseSeed=linkedSeed||((Date.now()^0xa3cc9e1b)>>>0);
let game='score',matchSeed=baseSeed,dailyDate=initialDate,weather='clear',cpuTurn=false,playerKicks=[],cpuKicks=[],duelWinner=null,taunted=false,pressurePlayed=false;
const rules=()=>MODES[game],timed=()=>rules().timed,duel=()=>game==='shootout'||game==='clutch',heat=()=>cpuTurn?0:heatLevel(streak);
const familyBest=()=>bestKey(game,dailyDate);
const effectiveWind=()=>WEATHER[weather].wind;
const shotArgs=()=>({heat:heat(),wind:effectiveWind()});
const modeFromLink=Object.hasOwn(MODES,query.get('mode'))?query.get('mode'):'score';

function safeRead(key){try{return localStorage.getItem(key)}catch{return null}}
function safeWrite(key,val){try{localStorage.setItem(key,val)}catch{}}
let graphicsPreference=safeRead('top-pens-graphics')||'auto',selectedVenue=Object.hasOwn(VENUES,query.get('venue'))?query.get('venue'):Object.hasOwn(VENUES,safeRead('top-pens-venue'))?safeRead('top-pens-venue'):'night';
if(graphicsPreference!=='auto'&&!Object.hasOwn(QUALITY,graphicsPreference))graphicsPreference='auto';
let defense=null,defenseSaves=0,pressure=null,pressureSignature='',heartbeatAttempt=false;
let history=[],replay=null,ignitePending=false,ignitionAge=Infinity;
let selected='driven',curve=0,aim={x:.55,y:.59},charge=null,curveHeld=0,aimPointer=null,runup=null,actorTime=0,kickAge=0;
let best=Number(safeRead('lm-precision-best'))||0, muted=safeRead('lm-arcade-muted')==='true', practice=false, mode='ready', W=1,H=1,DPR=1, g={}, clock=60, score=0, misses=0, streak=0, longest=0, goals=0, attempts=0, started=false, paused=false, stateTime=0, shot=null, target=null, keeper=null, drag=null, keyAim=null, particles=[], trails=[], lastNow=0, bg=null, sprites=null, spriteBounds=[], frame=0, resultMessageTimer=0, panelMode='', challengeBeat=false;
// Licensed football Foley and layered stadium atmosphere. Separate cues use independent players.
const soundSets={heartbeat:['heartbeat'],knuckle:['drive-2','drive-3'],pressure:['pressure'],fireKick:['fire-kick'],fireNet:['fire-net'],fireIgnite:['fire-ignite'],driven:['drive-1','drive-2','drive-3'],finesse:['finesse-1','finesse-2','finesse-3'],panenka:['chip-1','chip-2','chip-3'],net:['net-1','net-2'],softNet:['net-soft'],post:['post-1','post-2'],save:['save-1','save-2'],cheer:['cheer','cheer-2'],groan:['groan'],crowd:['crowd'],whistle:['whistle'],finish:['finish'],land:['land']};
const gains={heartbeat:.90,knuckle:.92,pressure:.86,fireKick:.74,fireNet:.62,fireIgnite:.74,driven:.88,finesse:.76,panenka:.64,net:.80,softNet:.70,post:.87,save:.66,cheer:.55,groan:.48,crowd:.44,whistle:.45,finish:.48,land:.34};
const FX={};for(const [kind,names] of Object.entries(soundSets))FX[kind]=names.map(name=>{let a=new Audio('audio/'+name+'.mp3?v=2');a.preload='auto';a.volume=gains[kind];a.loop=kind==='crowd'||kind==='heartbeat';if(kind==='heartbeat')a.playbackRate=1.34;return a});
let lastReaction=null;
function sound(kind,gain=1){if(muted||!FX[kind])return;try{let list=FX[kind],a=list[Math.floor(Math.random()*list.length)];if(kind==='crowd'&&!a.paused)return;if(kind==='cheer'||kind==='groan'){if(lastReaction){lastReaction.pause();lastReaction.currentTime=0}lastReaction=a}a.volume=Math.min(1,gains[kind]*gain);if(kind!=='crowd')a.currentTime=0;a.play().catch(()=>{})}catch{}}
function soundUI(){$('audio').title=muted?'Sound off':'Sound on';$('audio').setAttribute('aria-label',muted?'Enable sound':'Mute sound');$('audio').innerHTML=muted?'<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM17 9l5 6m0-6-5 6"/></svg>':'<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM17 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>'}
function toggleSound(){muted=!muted;safeWrite('lm-arcade-muted',muted);soundUI();if(muted)Object.values(FX).flat().forEach(a=>a.pause());else{sound('crowd');heartbeatAttempt=false;updateHUD();updatePressure(true)}}
$('audio').onclick=toggleSound;soundUI();
if(challengeScore){$('challengeName').textContent=challengeName.toUpperCase();$('challengeScore').textContent=challengeScore.toLocaleString()}
let world=null;
try {
 world=new PenaltyWorld($('worldCanvas'));
 applyGraphics(graphicsPreference,false);applyVenue(selectedVenue,false);
 world.installPack(name=>{
   if(name==='athlete'){bootProgress('striker');bootProgress('contact')}
   if(name==='glove')bootProgress('keeper')
 }).then(()=>world.stadiumReady).then(()=>{world.setPlace(selectedVenue);world.setWeather(weather);bootProgress('stadium');updateControls()}).catch(e=>{console.error('Imported asset loading failed',e);bootProgress('stadium',true);updateControls()});
}catch(error){console.error('3D initialisation failed',error);bootProgress('stadium',true)}
function applyGraphics(id,remember=true){
 if(id!=='auto'&&!Object.hasOwn(QUALITY,id))id='auto';graphicsPreference=id;
 if(remember)safeWrite('top-pens-graphics',id);const actual=qualityFor(id,!!world?.renderer.isSoftware,matchMedia('(max-width:750px)').matches,navigator.hardwareConcurrency||4);
 document.documentElement.dataset.graphics=actual;world?.setGraphics(actual);$('graphics').title='Graphics: '+(id==='auto'?'Auto ('+QUALITY[actual].label+')':QUALITY[actual].label);$('graphics').setAttribute('aria-label',$('graphics').title);
}
function applyVenue(id,remember=true){
 if(!Object.hasOwn(VENUES,id))id='night';selectedVenue=id;if(remember)safeWrite('top-pens-venue',id);
 world?.setPlace(id);$('venue').textContent=VENUES[id].short;$('venue').setAttribute('aria-label','Change venue, current '+VENUES[id].label);$('arena').dataset.venue=id;
 if(remember&&game!=='daily'&&(!started||practice))setWeather(VENUES[id].weather);
}
function resize(){
 const r=canvas.getBoundingClientRect();W=Math.max(1,r.width);H=Math.max(1,r.height);DPR=Math.min(1.65,QUALITY[document.documentElement.dataset.graphics]?.pixel||1.15,devicePixelRatio||1);
 canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);ctx.setTransform(DPR,0,0,DPR,0,0);
 if(!world)return;
 world.resize();world.setDefenseView(cpuTurn);
 if(cpuTurn){const [bx,by]=world.project(0,.115,11);g={bx,by,br:4};return}
 let [l,t]=world.goalPoint(-1,1),[rgt,b]=world.goalPoint(1,0),[bx,by]=world.project(0,.115,11),[cx,cy]=world.goalPoint(0,0);
 g={l,r:rgt,t,b,w:rgt-l,h:b-t,c:cx,bx,by,br:Math.max(4,(rgt-l)/7.32*.115*2.5),depth:20};keyAim=null
}
window.addEventListener('resize',resize);new ResizeObserver(resize).observe(canvas);
function pxy(x,y){return world.goalPoint(x,y)}
function coords(x,y){return world.fromScreen(x,y)}
function path(points,stroke,width=1,fill=null){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}}
function clearFireKick(){ $('arena').classList.remove('fire-kick','fire-net-impact') }
function fireKickShake(kind){clearFireKick();$('arena').classList.add(kind)}
function setWeather(kind){
 if(!Object.hasOwn(WEATHER,kind))kind='clear';weather=kind;weatherFX.set(kind);world?.setWeather(kind);
 $('weather').textContent=WEATHER[kind].label;$('weather').setAttribute('aria-label','Change weather, current '+WEATHER[kind].label);
 $('weatherBadge').hidden=kind==='clear';$('weatherBadge').textContent=WEATHER[kind].symbol;
}
function stopPressureAudio(){
 for(const key of ['heartbeat','pressure']){const a=FX[key]?.[0];if(a){a.pause();a.currentTime=0}}
 heartbeatAttempt=false;
}
function crowdLevel(){
 if(FX.crowd?.[0])FX.crowd[0].volume=pressure&&!paused&&!['result','replay','ended'].includes(mode)? .92:Math.min(.93,.40+.034*Math.min(streak,12)+heatLevel(streak)*.045);
}
function updatePressure(force=false){
 if(['ready','charging','cpuReady'].includes(mode)){
  pressure=pressureScenario({game,clock,misses,streak,player:playerKicks,cpu:cpuKicks,cpuTurn,started});
 }
 const active=!!pressure&&!['ended','replay','result'].includes(mode)&&!paused;
 const sig=active?pressure.kind+'|'+pressure.title:'';
 if(force||pressureSignature!==sig){
  pressureSignature=sig;
  $('pressureBanner').hidden=!active;
  $('arena').classList.toggle('pressure-active',active);
  $('arena').dataset.pressure=active?pressure.kind:'';
  if(active){$('pressureTitle').textContent=pressure.title;$('pressureDetail').textContent=pressure.detail}
  crowdLevel()
 }
 const audible=active&&!muted&&started&&!document.hidden&&mode!=='flight';
 if(!audible){
  const hb=FX.heartbeat[0];if(!hb.paused){hb.pause();hb.currentTime=0}heartbeatAttempt=false;
 }else if(!heartbeatAttempt){
  heartbeatAttempt=true;sound('heartbeat',1);if(!pressurePlayed){pressurePlayed=true;sound('pressure',.75)}
 }
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPressureAudio();else updatePressure(true)});
function noCurve(type=selected){return type==='panenka'||type==='knuckle'}
function specialName(a){return a?.surge?HEAT[a.heat].label+' · HEAT STRIKE':a?.banana?'BANANA CURL':a?.knuckle?'KNUCKLEBALL':''}
function updateSpecial(){
 const a=mode==='striking'?runup?.a:mode==='flight'?shot:null,name=specialName(a);
 $('specialBanner').hidden=!name;
 if(name){$('specialTitle').textContent=name;$('specialDetail').textContent=(a.surge?'SUPERCHARGED':a.banana?'CONTROLLED CURL':'LOW SPIN · LATE SWERVE')+' · '+a.speed+' KM/H'}
}
function nextTarget(opponent=false){
  cpuTurn=opponent;taunted=false;pressurePlayed=false;pressure=null;stopPressureAudio();weatherFX.reset();
  coldBreath.reset();clearFireKick();
  ignitionAge=Infinity;
  if(!opponent&&ignitePending&&isOnFire(streak)){ignitionAge=0;ignitePending=false;sound('fireIgnite')}
  $('clock').classList.remove('time-earned');
  const round=opponent?cpuKicks.length:attempts;
  target=targetFor(matchSeed,round);
  const kind=opponent?'human':keeperKind(round),info=opponent?HUMAN_KEEPER:KEEPER_TYPES[kind],h=shotHistory(opponent?[]:history),random=stream(matchSeed,round,opponent?'cpu-keeper':'keeper');
  keeper={kind,phase:random()*TAU,shift:(random()-.5)*.12+(kind==='analyst'?h.bias*.13:0),x:0,base:0,dir:0,go:0,jump:0,dy:.42,ky:.42,pose:0,delay:0,duration:.35,age:0,vertical:false,reach:info.reach,landedSound:false};
  $('keeperName').textContent=info.name;$('keeperHint').textContent=info.hint;$('keeperLevel').textContent=opponent?'YOU':'LV '+keeperLevel(goals,streak);
  aim={x:0,y:.58};keyAim=null;drag=null;shot=null;trails=[];stateTime=0;mode=opponent?'cpuReady':'ready';charge=null;runup=null;kickAge=0;actorTime=0;aimPointer=null;curveHeld=0;
  defense=null;
  if(opponent){
   const pick=cpuChoice(matchSeed,cpuKicks.length),config=SHOTS[pick.type],mid=(config.low+config.high)/2;
   selected=pick.type;curve=pick.curve;aim=pick.aim;
   const power=pick.quality<.12?config.high+.055:mid+(pick.quality-.5)*.065;
   const a=makeShot({aim,power,curve,type:selected,heat:0,wind:effectiveWind()});
   a.travel=Math.max(.87,a.travel*1.28);
   defense={a,base:0,move:0,locked:null};
   Object.assign(keeper,standingPlan(0));$('instructions').classList.add('hidden');
   $('message').classList.remove('show');resultMessageTimer=0;sound('whistle',.65);
  }
  $('watchReplay').hidden=true;
  $('arena').classList.toggle('defending',opponent);
  $('controlDeck').hidden=opponent;$('keeperDeck').hidden=!opponent;
  if(world?.ready)resize();
  $('pitch').setAttribute('aria-label',opponent?'Keeper view. Hold move to position. Choose one of the six save zones.':'Tap or drag inside the goal to aim. Use the shoot button to charge power and release.');
  if(!opponent&&attempts===0)$('instructions').classList.remove('hidden');

  updateControls();updateHUD();updatePressure(true)
}
function reset(newGame=game){hudSignature='';
  game=Object.hasOwn(MODES,newGame)?newGame:'score';practice=game==='practice';
  dailyDate=game==='daily'&&modeFromLink==='daily'&&query.get('day')?initialDate:dayKey();
  matchSeed=game==='daily'?hashSeed('TOP PENS DAILY '+dailyDate):game===modeFromLink&&linkedSeed?linkedSeed:baseSeed;
  cpuTurn=false;defense=null;defenseSaves=0;playerKicks=game==='clutch'?[true,true,false,true,true]:[];cpuKicks=game==='clutch'?[true,false,true,true,true]:[];pressure=null;stopPressureAudio();duelWinner=null;best=Number(safeRead(familyBest()))||0;
  ignitePending=false;ignitionAge=Infinity;clearFireKick();$('clock').classList.remove('time-earned');history=[];replay=null;$('replayHUD').hidden=true;$('arena').classList.remove('replaying');if(world?.ready)resize();
  clock=60;selected='driven';curve=0;score=misses=streak=longest=goals=attempts=0;started=false;paused=false;challengeBeat=false;particles=[];trails=[];resultMessageTimer=0;$('message').classList.remove('show');$('panel').hidden=true;panelMode='';
  $('modeLabel').textContent=rules().label.toUpperCase();$('matchMode').textContent=rules().label;$('matchMode').setAttribute('aria-label','Game modes, current '+rules().label);
  $('challenge').hidden=!(challengeScore&&game===modeFromLink);
  $('dailyBadge').hidden=game!=='daily';$('dailyBadge').textContent='DAILY · '+dailyDate;
  $('instructions').classList.remove('hidden');
  setWeather(game==='daily'?'clear':game===modeFromLink&&Object.hasOwn(WEATHER,query.get('weather'))?query.get('weather'):VENUES[selectedVenue].weather);
  nextTarget();updateHUD()
}
function mult(){return Math.min(4,1+Math.floor(streak/3))}
function kickDots(arr){const sudden=playerKicks.length>=5&&cpuKicks.length>=5&&(!duelWinner||playerKicks.length>5||cpuKicks.length>5),start=sudden?5:0,n=sudden?Math.max(1,playerKicks.length-5,cpuKicks.length-5):5;return Array.from({length:n},(_,i)=>'<i class="'+(arr[start+i]===true?'made':arr[start+i]===false?'missed':'')+'"></i>').join('')}
let hudSignature='';
function updateHUD(){
 const sig=[game,score,best,Math.ceil(clock),misses,streak,cpuTurn,playerKicks.join(','),cpuKicks.join(','),weather,duelWinner].join('|');
 if(sig===hudSignature)return;hudSignature=sig;
 $('score').textContent=score.toLocaleString();$('best').textContent=best.toLocaleString();
 $('clockLabel').textContent=timed()?'TIME LEFT':duel()?'SHOOTOUT':game==='survival'?'SURVIVAL':'PRACTICE';
 $('clock').innerHTML=timed()?Math.ceil(clock)+'<span>s</span>':duel()?countGoals(playerKicks)+' : '+countGoals(cpuKicks):'∞';
 $('timeBar').style.transform='scaleX('+(timed()?clamp(clock/60,0,1):1)+')';$('timeBar').style.background=timed()&&clock<10?'#ff866e':'#e7ff58';
 $('duelBoard').hidden=!duel();if(duel()){
  $('duelTurn').textContent=duelWinner?(duelWinner==='win'?'YOU WIN':'CPU WINS'):playerKicks.length>=5&&cpuKicks.length>=5?'SUDDEN DEATH · '+(cpuTurn?'DEFEND':'SHOOT'):cpuTurn?'YOUR SAVE':'YOUR SHOT';
  $('playerDots').innerHTML=kickDots(playerKicks);$('cpuDots').innerHTML=kickDots(cpuKicks);
  $('playerDots').setAttribute('aria-label','You: '+countGoals(playerKicks)+' of '+playerKicks.length);$('cpuDots').setAttribute('aria-label','CPU: '+countGoals(cpuKicks)+' of '+cpuKicks.length);
 }
 $('combo').textContent='×'+mult();$('streakCount').textContent=streak+' IN A ROW';
 const lives=rules().lives,remaining=Math.max(0,lives-misses);
 $('lives').style.visibility=lives?'visible':'hidden';$('lives').setAttribute('aria-label',remaining+' '+(remaining===1?'chance':'chances')+' left');[...$('lives').children].forEach((e,i)=>{e.hidden=i>=lives;e.classList.toggle('lost',i>=remaining)});
 const level=heatLevel(streak),tier=HEAT[level];for(let el of [$('arena'),$('controlDeck')]){el.classList.toggle('hot-streak',level>0);el.dataset.heat=level}
 $('fireStatus').textContent=level===3?'UNSTOPPABLE':level?tier.label+' · '+streak+'/'+HEAT[level+1].threshold:Math.min(streak,5)+' / 5 FIRE';
 [...$('heatMeter').children].forEach((e,i)=>{e.classList.toggle('lit',i<streak);e.dataset.stage=Math.floor(i/5)+1});
 crowdLevel();
}
function pointer(e){const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
function artReady(){return !!world?.ready}
function canAim(){return !!world?.ready&&!paused&&!cpuTurn&&(mode==='ready'||mode==='charging')}
function aimAt(e){let p=pointer(e);if(p.y>g.b+g.h*.18||p.y<g.t-g.h*.2||Math.abs(p.x-g.c)>g.w*.65)return false;let a=coords(p.x,p.y);aim={x:clamp(a.x,-1.14,1.14),y:clamp(a.y,.035,1.12)};$('instructions').classList.add('hidden');return true}
canvas.addEventListener('pointerdown',e=>{if(!canAim()||e.button>0||!aimAt(e))return;aimPointer=e.pointerId;canvas.setPointerCapture(e.pointerId);e.preventDefault()});
canvas.addEventListener('pointermove',e=>{if(canAim()&&aimPointer===e.pointerId)aimAt(e)});
function endAim(e){if(aimPointer===e.pointerId){aimPointer=null;try{canvas.releasePointerCapture(e.pointerId)}catch{}}}
canvas.addEventListener('pointerup',endAim);canvas.addEventListener('pointercancel',endAim);
function updateControls(){
  updateDefenseHUD();updateSpecial();
  let config=SHOTS[selected],p=mode==='charging'&&charge?charge.power:shot?.power||runup?.a.power||0;
  for(let b of document.querySelectorAll('.shotType')){let chosen=b.dataset.type===selected;b.classList.toggle('chosen',chosen);b.setAttribute('aria-pressed',String(chosen));b.disabled=mode!=='ready'||paused||cpuTurn}
  $('techDesc').textContent=config.desc;$('powerZone').style.left=(config.low*100)+'%';$('powerZone').style.right=(100-config.high*100)+'%';const mid=(config.low+config.high)/2;$('powerSweet').style.left=((mid-config.sweet)*100)+'%';$('powerSweet').style.right=((1-mid-config.sweet)*100)+'%';
  let disabled=!canAim()||noCurve();for(const id of ['curveLeft','curveRight','curveZero'])$(id).disabled=disabled;
  const banana=selected==='finesse'&&Math.abs(curve)>=.80;
  $('curveVal').textContent=selected==='knuckle'?'NO SPIN':selected==='panenka'?'NO CURVE':banana?'BANANA '+(curve<0?'LEFT':'RIGHT'):curve===0?'STRAIGHT':Math.round(Math.abs(curve)*100)+'% '+(curve<0?'LEFT':'RIGHT');
  $('controlDeck').dataset.special=banana?'banana':selected==='knuckle'?'knuckle':'';
  if(banana)$('techDesc').textContent='Banana curl · release in green or gold';
  $('curveLeft').classList.toggle('pressing',curveHeld<0);$('curveRight').classList.toggle('pressing',curveHeld>0);
  $('shoot').disabled=!canAim()||!artReady();updatePower(p);if(!artReady()){const failed=bootFailed;$('shootText').textContent=failed?'RELOAD TO PLAY':'LOADING PLAYERS…';$('shootSub').textContent=failed?'3D SCENE COULD NOT LOAD':'PREPARING THE PITCH'}
}
function updatePower(p){
  let config=SHOTS[selected],charging=mode==='charging',quality=powerQuality(selected,p),perfect=charging&&quality==='perfect',clean=charging&&quality==='clean',over=charging&&quality==='over';
  $('shotPower').textContent=Math.round(p*100)+'%';$('newPower').setAttribute('aria-valuenow',Math.round(p*100));$('powerFill').style.width=p*100+'%';$('powerNeedle').style.left=p*100+'%';
  $('shoot').classList.toggle('charging',charging);$('shoot').classList.toggle('perfect',perfect);$('shoot').classList.toggle('clean',clean);$('shoot').classList.toggle('over',over);
  $('shotLabel').textContent=perfect?(heat()>0&&selected!=='panenka'?'HEAT STRIKE':selected==='knuckle'?'KNUCKLE TIMING':'PERFECT TIMING'):clean?'GOOD TIMING':over?'OVERPOWERED':mode==='striking'?'POWER LOCKED':mode==='flight'?'BALL IN FLIGHT':mode==='result'?'STRIKE COMPLETE':mode==='replay'?'INSTANT REPLAY':'POWER';
  $('shootText').textContent=perfect?'RELEASE NOW':clean?'GOOD — RELEASE':over?'OVERHIT!':charging?'CHARGING…':mode==='striking'?'RUN-UP…':mode==='flight'?'SHOT AWAY':mode==='result'?'NEXT BALL…':mode==='replay'?'REPLAY…':'HOLD TO SHOOT';
  if(cpuTurn){$('shootText').textContent='CPU PENALTY';$('shootSub').textContent='OPPONENT’S TURN';return}
  $('shootSub').textContent=charging?'RELEASE TO KICK':mode==='ready'?'HIT GOLD FOR PERFECT':' ';
}
for(let b of document.querySelectorAll('.shotType'))b.addEventListener('click',()=>{if(mode!=='ready'||paused||cpuTurn)return;selected=b.dataset.type;if(noCurve())curve=0;updateControls()});
function addCurve(d,amount){if(!canAim()||noCurve())return;curve=clamp(curve+d*amount,-1,1);if(Math.abs(curve)<.005)curve=0;updateControls()}
for(const [id,d] of [['curveLeft',-1],['curveRight',1]]){
  const b=$(id);b.addEventListener('pointerdown',e=>{if(!canAim()||b.disabled)return;curveHeld=d;addCurve(d,.15);b.setPointerCapture(e.pointerId);e.preventDefault()});
  const finish=()=>{if(curveHeld===d)curveHeld=0;updateControls()};b.addEventListener('pointerup',finish);b.addEventListener('pointercancel',finish);b.addEventListener('lostpointercapture',finish);
  b.addEventListener('click',e=>{if(e.detail===0)addCurve(d,.15)})
}
$('curveZero').onclick=()=>{if(canAim()){curve=0;updateControls()}};
const shootButton=$('shoot');
function startCharge(){
  if(mode!=='ready'||paused||cpuTurn||!artReady()||!bootFinished||$('app').inert)return false;const opening=!started;started=true;mode='charging';stateTime=0;
  charge={time:performance.now(),elapsed:0,power:.10};
  // Holding power and the run-up never start the keeper's dive clock.
  keeper.base=keeper.x;keeper.dir=0;keeper.go=keeper.x;keeper.pose=1;keeper.jump=0;keeper.age=0;keeper.ky=.42;
  $('instructions').classList.add('hidden');sound('crowd');if(opening)sound('whistle');heartbeatAttempt=false;updatePressure(true);updateControls();return true
}
function releaseCharge(){
  if(mode!=='charging'||paused||!charge)return;
  charge.elapsed=Math.max(charge.elapsed,(performance.now()-charge.time)/1000);charge.power=chargePower(charge.elapsed);
  beginRunup(makeShot({aim,power:charge.power,curve,type:selected,...shotArgs()}));
}
function cancelCharge(){if(mode==='charging'){charge=null;mode='ready';keeper.pose=0;stateTime=0;updateControls()}}
shootButton.addEventListener('pointerdown',e=>{if(e.button>0||!startCharge())return;shootButton.setPointerCapture(e.pointerId);e.preventDefault()});
shootButton.addEventListener('pointerup',e=>{releaseCharge();try{shootButton.releasePointerCapture(e.pointerId)}catch{}});
shootButton.addEventListener('pointercancel',cancelCharge);
shootButton.addEventListener('lostpointercapture',()=>{if(mode==='charging')cancelCharge()});
shootButton.addEventListener('contextmenu',e=>e.preventDefault());
shootButton.addEventListener('click',e=>{if(e.detail===0&&mode==='ready'){if(startCharge()){charge.elapsed=((SHOTS[selected].low+SHOTS[selected].high)/2-.10)*1.48/.90;charge.power=chargePower(charge.elapsed);releaseCharge()}}});
window.addEventListener('keydown',e=>{
 if(paused)return;
 if(cpuTurn){const key=e.key.toLowerCase(),moves={a:-1,d:1,arrowleft:-1,arrowright:1},zones={q:[-1,true],w:[0,true],e:[1,true],z:[-1,false],x:[0,false],c:[1,false]};if(key in moves){e.preventDefault();if(!e.repeat)moveDefense(moves[key])}else if(key in zones){e.preventDefault();if(!e.repeat)commitDefense(...zones[key])}return}
 if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)startCharge();return}
 if(!canAim())return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft')aim.x-=.10;if(e.key==='ArrowRight')aim.x+=.10;if(e.key==='ArrowUp')aim.y+=.07;if(e.key==='ArrowDown')aim.y-=.07;aim.x=clamp(aim.x,-1.14,1.14);aim.y=clamp(aim.y,.04,1.12)}
 if(e.key==='q')addCurve(-1,.15);if(e.key==='e')addCurve(1,.15)
});
window.addEventListener('keyup',e=>{const key=e.key.toLowerCase();if(cpuTurn&&['a','d','arrowleft','arrowright'].includes(key)){stopMove(key==='a'||key==='arrowleft'?-1:1);return}if(e.code==='Space'&&mode==='charging'&&e.target.tagName!=='BUTTON'){e.preventDefault();releaseCharge()}});
shootButton.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)startCharge()}});
shootButton.addEventListener('keyup',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();releaseCharge()}});
function beginRunup(a){
  if(mode!=='charging'||paused)return;
  updatePressure();
  runup={a,t:0,duration:RUNUP_TIMES[a.type]};charge=null;mode='striking';stateTime=0;curveHeld=0;
  updateControls();
}
function defenseClock(){
 if(!defense)return 0;
 if(mode==='cpuReady')return -(Math.max(0,READY_TIME-stateTime)+RUNUP_TIMES[defense.a.type]);
 if(mode==='striking')return runup.t-runup.duration;
 if(mode==='flight')return shot.t;
 if(mode==='result'||mode==='ended')return shot.travel+shot.impact;
 return 0;
}
function canDefend(){return cpuTurn&&!!defense&&!paused&&!defense.locked&&['cpuReady','striking','flight'].includes(mode)}
function moveDefense(d){if(!canDefend())return;defense.move=d;defense.base=moveKeeper(defense.base,d,.045);updateDefenseHUD()}
function stopMove(d){if(defense&&defense.move===d)defense.move=0;updateDefenseHUD()}
function commitDefense(dir,high){
 if(!canDefend())return;
 const at=defenseClock();defense.locked={dir,high,at};defense.move=0;
 Object.assign(keeper,humanPlan(defense.base,dir,high,at));updateDefenseHUD();
 if(navigator.vibrate)navigator.vibrate(12);
}
function updateDefenseHUD(){
 const deck=$('keeperDeck');if(!cpuTurn||!defense)return;
 const time=defenseClock(),locked=defense.locked,can=canDefend(),live=mode==='flight'&&time>=Math.max(0,defense.a.travel-.66);
 let prompt=mode==='result'||mode==='ended'?shot?.outcome==='save'?'SAVED!':shot?.outcome==='goal'?'GOAL CONCEDED':'OFF TARGET':locked?'DIVE LOCKED':live?'SAVE NOW!':mode==='flight'?'TRACK THE BALL':time>-.43?'GET SET…':'READ THE RUN-UP';
 $('defensePrompt').textContent=prompt;deck.classList.toggle('live',live&&!locked);
 const total=READY_TIME+RUNUP_TIMES[defense.a.type]+defense.a.travel;
 $('defenseProgress').style.width=clamp(100*(time+READY_TIME+RUNUP_TIMES[defense.a.type])/total,0,100)+'%';
 deck.style.setProperty('--save-window',((total-.66)/total*100)+'%');
 $('defenseHint').textContent=mode==='result'||mode==='ended'?(shot.outcome==='save'&&!keeper.committed?'HELD POSITION':shot.outcome==='goal'&&keeperTiming(keeper,shot.travel)==='GOOD TIMING'?'GOOD TIMING · MISREAD SHOT':keeperTiming(keeper,shot.travel)):locked?'One commitment per shot':live?'Choose height and direction':mode==='flight'?'Watch the ball…':'Hold MOVE to shuffle. Wait for the kick.';
 for(const b of deck.querySelectorAll('.saveZone')){b.disabled=!can;b.classList.toggle('chosen',!!locked&&+b.dataset.dir===locked.dir&&!!+b.dataset.high===locked.high)}
 for(const [id,d] of [['moveLeft',-1],['moveRight',1]]){$(id).disabled=!can;$(id).classList.toggle('pressing',defense.move===d)}
}
for(const b of document.querySelectorAll('.saveZone')){
 b.addEventListener('pointerdown',e=>{if(e.button===0&&canDefend()){e.preventDefault();commitDefense(+b.dataset.dir,!!+b.dataset.high)}});
 b.addEventListener('click',e=>{if(e.detail===0)commitDefense(+b.dataset.dir,!!+b.dataset.high)})
}
for(const [id,d] of [['moveLeft',-1],['moveRight',1]]){
 const b=$(id);b.addEventListener('pointerdown',e=>{if(!canDefend()||e.button!==0)return;b.setPointerCapture(e.pointerId);moveDefense(d);e.preventDefault()});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>stopMove(d));
 b.addEventListener('click',e=>{if(e.detail===0&&canDefend()){moveDefense(d);stopMove(d)}})
}
window.addEventListener('blur',()=>{if(defense)defense.move=0});
function fire(a){
  if(mode!=='striking'||paused)return;
  if(!cpuTurn){const plan=planKeeper({kind:keeper.kind,base:keeper.x,shot:a,goals:cpuTurn?countGoals(cpuKicks):goals,streak:cpuTurn?0:streak,history:cpuTurn?[]:history,random:stream(matchSeed,cpuTurn?cpuKicks.length:attempts,cpuTurn?'cpu-plan':'save-plan')});Object.assign(keeper,plan);attempts++;}
  else if(!defense.locked)Object.assign(keeper,standingPlan(defense.base));
  shot={...a,t:0,outcome:null,impact:0};charge=null;runup=null;curveHeld=0;mode='flight';stateTime=0;kickAge=0;trails=[];sound(a.type,.80+.20*a.power+(a.hot?.10:0));if(a.hot){sound('fireKick',a.surge?1.25:a.type==='panenka'?.68:1);fireKickShake('fire-kick')}kickTurf();updatePressure();updateControls();
}
function keeperAt(t){return keeperMotion(keeper,t)}
function setKeeperPose(k){keeper.x=k.x;keeper.ky=k.y;keeper.jump=k.f;keeper.age=k.age;keeper.pose=k.f>.19?(keeper.dir<0?2:3):1;if(keeper.dir&&k.age>=keeper.duration+.08&&!keeper.landedSound){keeper.landedSound=true;sound('land')}}
function resolve(){
 stopPressureAudio();
 const a=shot,k=keeperAt(a.travel);a.committed=!!keeper.dir&&k.f>.55;
 if(!cpuTurn){history.push({x:a.x,y:a.y,type:a.type});if(history.length>8)history.shift()}
 const outcome=goalOutcome(a,k),goal=outcome==='goal';shot.outcome=outcome;if(outcome==='save')shot.save=saveDetails(a,k);shot.impact=0;mode='result';stateTime=0;
 if(duel()){(cpuTurn?cpuKicks:playerKicks).push(goal);duelWinner=shootoutResult(playerKicks,cpuKicks)}
 updatePressure(true);
 if(cpuTurn){
  const saveLabels={catch:'CAUGHT!',tip:'FINGERTIP SAVE!',foot:'FOOT SAVE!',parry:'GREAT SAVE!'};
  if(goal){a.finish=world.beginGoalFinish(a);sound('groan',.8)}else{if(outcome==='wood')sound('post');if(outcome==='save'){defenseSaves++;sound('save');if(navigator.vibrate)navigator.vibrate(30)}sound('cheer',duelWinner==='win'?1.7:pressure?1.3:1)}
  const timing=!keeper.committed&&outcome==='save'?'HELD POSITION':keeperTiming(keeper,a.travel);
  announce(duelWinner==='win'?'SHOOTOUT WON!':duelWinner==='lose'?'CPU WINS!':goal?'CPU SCORES!':outcome==='save'?saveLabels[shot.save.kind]:'CPU MISSES!',(goal||outcome==='save'?timing+' · ':'')+countGoals(playerKicks)+' — '+countGoals(cpuKicks),goal);
  a.replayEligible=false;updateHUD();updateControls();return
 }
 if(goal){
  goals++;streak++;longest=Math.max(longest,streak);const result=scoreShot(a,target,streak),{accurate,top,points,timeBonus}=result;score+=points;
  if(timed()){clock+=timeBonus;$('clock').classList.add('time-earned')}
  let label=a.banana?'BANANA CURL!':a.knuckle?'KNUCKLEBALL!':a.type==='panenka'&&a.committed?'PANENKA!':accurate?'BULLSEYE!':top?'TOP BINS!':a.type==='finesse'&&Math.abs(a.curve)>.55?'WHAT A CURL!':a.quality==='perfect'?'PERFECT STRIKE!':'GOAL!';
  const level=heatLevel(streak),ignited=level>0&&streak===HEAT[level].threshold;
  if(ignited){label=HEAT[level].label+'!';ignitePending=true}else if(a.surge)label='HEAT STRIKE!';else if(a.hot&&!top&&!accurate&&!a.banana&&!a.knuckle)label=a.heat===3?'THUNDEROUS FINISH!':a.heat===2?'ELECTRIC FINISH!':'BLAZING FINISH!';
  if(duelWinner==='win')label='WINNING PENALTY!';
  a.replayEligible=true;$('watchReplay').hidden=false;
  a.finish=world.beginGoalFinish(a);
  announce(label,'+'+points+' PTS · '+a.speed+' KM/H'+(ignited?' · NEXT BALL UPGRADED':a.surge?' · SUPERCHARGED':a.hot?' · '+HEAT[a.heat].label+' +'+result.fireBonus*result.multiplier:a.banana?' · CONTROLLED CURL':a.knuckle?' · LOW SPIN':''),false,timed()?timeBonus:0);
  sound('cheer',1+.095*Math.min(streak,5)+(a.quality==='perfect'?.14:0)+((a.hot||ignited)?.55:0)+(pressure?.35:0)+(duelWinner==='win'?.65:0));if(navigator.vibrate)navigator.vibrate(25);
  if(!practice&&score>best){best=score;safeWrite(familyBest(),best)}
  if(challengeScore&&game===modeFromLink&&score>challengeScore)challengeBeat=true;
 }else{
  misses++;streak=0;ignitePending=false;ignitionAge=Infinity;
  let wood=outcome==='wood',saved=outcome==='save',short=outcome==='short';
  announce(duelWinner==='lose'?'SHOOTOUT LOST!':wood?'WOODWORK!':saved?'SAVED!':short?'TOO WEAK!':'OFF TARGET',wood?'So close':saved?(a.type==='panenka'?'Chip a keeper who commits early':'Read the keeper & find the open corner'):short?'Build more power':a.quality==='over'?'Release earlier — too much power':'Adjust aim or curl',true);
  if(a.hot)$('message').lastChild.textContent+=' · STREAK LOST';
  if(wood)sound('post');if(saved)sound('save');sound('groan');if(navigator.vibrate)navigator.vibrate([20,25,20])
 }updateHUD();updateControls()
}
function announce(title,subtitle,miss,timeBonus=0){let m=$('message');m.innerHTML='<strong></strong><p></p>';m.firstChild.textContent=title;m.lastChild.textContent=subtitle;if(timeBonus){const bonus=document.createElement('span');bonus.className='result-time';bonus.textContent='+'+timeBonus+'s';m.lastChild.append(' ',bonus)}m.className='message show'+(miss?' miss':'');resultMessageTimer=1.0}
function showPanel(kind){
 cancelCharge();if(defense)defense.move=0;if(kind==='result'&&mode==='ended')sound('finish');paused=true;stopPressureAudio();updatePressure(true);updateControls();panelMode=kind;$('panel').hidden=false;
 let play=$('panelPlay'),share=$('panelShare'),close=$('panelClose');share.hidden=kind!=='result';close.hidden=kind==='result';play.hidden=false;
 $('panel').querySelector('.panel').classList.toggle('modePanel',kind==='modes'||kind==='graphics'||kind==='venues');
 if(kind==='graphics'||kind==='venues'){
  $('panelTag').textContent='TOP PEN’S';$('panelTitle').textContent=kind==='graphics'?'GRAPHICS QUALITY':'CHOOSE YOUR GROUND';
  if(kind==='graphics'){
   const actual=qualityFor(graphicsPreference,!!world?.renderer.isSoftware,matchMedia('(max-width:750px)').matches,navigator.hardwareConcurrency||4);
   const options={auto:{label:'Auto',description:'Recommended for this device · '+QUALITY[actual].label},...QUALITY};
   $('panelBody').innerHTML='<div class="modeOptions">'+Object.entries(options).map(([id,q])=>'<button class="modeOption '+(id===graphicsPreference?'selected':'')+'" data-quality="'+id+'"><b>'+q.label+'</b><span>'+q.description+'</span></button>').join('')+'</div>'+(world?.renderer.isSoftware?'<p class="graphicsNote">Compatible renderer: texture and resolution settings apply; GPU-only grass blades and shadow maps require WebGL.</p>':'');
   for(const b of $('panelBody').querySelectorAll('[data-quality]'))b.onclick=()=>{applyGraphics(b.dataset.quality);hidePanel()};
  }else{
   $('panelBody').innerHTML='<div class="venueOptions">'+Object.entries(VENUES).map(([id,v])=>'<button class="venueOption '+(id===selectedVenue?'selected':'')+'" data-venue="'+id+'"><span class="venueThumb venue-'+id+'"></span><span class="venueCopy"><b>'+v.label+'</b><small>'+v.description+'</small></span></button>').join('')+'</div>';
   for(const b of $('panelBody').querySelectorAll('[data-venue]'))b.onclick=()=>{applyVenue(b.dataset.venue);hidePanel()};
  }
  play.hidden=true;share.hidden=true;close.hidden=false;close.textContent='Back to pitch';close.onclick=hidePanel;return
 }
 if(kind==='modes'){
  $('panelTag').textContent='TOP PEN’S';$('panelTitle').textContent='CHOOSE YOUR GAME';
  $('panelBody').innerHTML='<div class="modeOptions">'+Object.entries(MODES).map(([id,m])=>'<button class="modeOption '+(id===game?'selected':'')+'" data-mode="'+id+'"><b>'+m.label+'</b><span>'+m.description+'</span></button>').join('')+'</div>';
  for(let button of $('panelBody').querySelectorAll('[data-mode]'))button.onclick=()=>reset(button.dataset.mode);
  play.hidden=true;close.textContent='Back to pitch';close.onclick=hidePanel;return
 }
 if(kind==='result'){
  $('panelTag').textContent=challengeBeat?'CHALLENGE BEATEN':score===best&&score?'PERSONAL BEST':rules().label.toUpperCase();
  $('panelTitle').textContent=duel()?duelWinner==='win'?'YOU WIN!':'CPU WINS':game==='survival'?'RUN OVER':misses>=rules().lives?'OUT OF LIVES':"TIME’S UP";
  $('panelBody').innerHTML=(duel()?'<div class="panel-score">'+countGoals(playerKicks)+' — '+countGoals(cpuKicks)+'</div><p>YOU &nbsp; / &nbsp; CPU</p>':'<div class="panel-score">'+score.toLocaleString()+'</div>')+'<div class="statRow"><div><b>'+goals+'/'+attempts+'</b><small>GOALS</small></div><div><b>'+longest+'</b><small>BEST STREAK</small></div></div>'+(duel()?'<p>'+defenseSaves+' saves · '+score.toLocaleString()+' points</p>':'');
  play.textContent='PLAY AGAIN';play.onclick=()=>reset(game);share.onclick=shareChallenge;share.textContent='CHALLENGE A MATE';
 }else{
  $('panelTag').textContent='THE RULES';$('panelTitle').textContent='BEAT THE KEEPER';
  $('panelBody').innerHTML='<div class="how"><p><b>Aim:</b> tap or drag the reticle inside the goal.</p><p><b>Technique:</b> Driven for speed, Finesse for bend, Panenka to chip a committed keeper, and Knuckle for a dipping, low-spin shot. Full Finesse curl (80%+) and good timing creates a controlled Banana Curl. Knuckle needs precise timing and does not take manual spin. The ball swerves subtly late in flight.</p><p><b>Timing:</b> hold SHOOT and release in green, or gold for perfect timing. Keepers react after contact.</p><p><b>Streak powers:</b> 5 goals = On Fire; 10 = Overdrive; 15 = Unstoppable. Each tier adds speed, points and time in timed modes; the highest tiers boost curve. Hit gold while on fire for a faster, supercharged Heat Strike. A miss resets the streak.</p><p><b>Modes:</b> Score Attack and Daily start with 60 seconds and three chances. Survival has no clock but one miss ends the run. Shootout alternates shooting and goalkeeping for five penalties each; ties go to sudden death. As keeper hold MOVE to shuffle, then choose a high/low save zone while the ball is travelling. Diving too early or too late can cost a goal. Last Minute starts 4–4 in sudden death. Crucial kicks activate pressure sound and crowd effects. The gameplay camera stays fixed; tap Watch replay after a goal for slow motion. Practice is unlimited.</p><p><b>Weather:</b> Rain and snow affect the atmosphere; wind drifts the shot. Daily uses clear conditions for fair comparison. Weather and venue are set before a competitive run. Choose a ground at the bottom of the pitch; use the graphics button to adjust visual quality.</p><p><b>Keyboard:</b> arrows to aim, Q/E to curve, hold space to charge. In goal use A/D or arrows to move; Q/W/E for high saves and Z/X/C for low saves (left/centre/right).</p><p>Sound effects: <a href="https://jcsounds.itch.io/footballpackvol1" target="_blank" rel="noopener noreferrer">JC Sounds</a> (<a href="audio/CREDITS.txt" target="_blank" rel="noopener noreferrer">credits</a>).</p></div>';
  play.textContent='LET’S PLAY';play.onclick=hidePanel;close.textContent='Back to pitch';close.onclick=hidePanel
 }
}
function hidePanel(){if(mode==='ended'){showPanel('result');return}$('panel').hidden=true;paused=false;panelMode='';updatePressure(true);updateControls()}
function shareChallenge(){
 let url=new URL(location.href);url.search='';url.searchParams.set('beat',score);url.searchParams.set('seed',matchSeed);url.searchParams.set('mode',game);url.searchParams.set('weather',weather);url.searchParams.set('venue',selectedVenue);if(game==='daily')url.searchParams.set('day',dailyDate);url.searchParams.set('by','Rival');
 let msg='I scored '+score+' in Top Pen’s '+rules().label+'. Beat my score!';
 if(navigator.share)navigator.share({title:"Top Pen's",text:msg,url:url.href}).catch(()=>{});else if(navigator.clipboard)navigator.clipboard.writeText(url.href).then(()=>toast('Challenge link copied')).catch(()=>toast('Copy this link: '+url.href));else toast(url.href)
}
function toast(text){let old=$('panelBody').querySelector('.toast');if(old)old.remove();let p=document.createElement('div');p.className='toast';p.textContent=text;$('panelBody').append(p)}
$('venue').onclick=()=>{if(!world?.ready||!canAim()||mode==='charging')return;if(started&&!practice){announce('VENUE LOCKED','Restart to change the ground',false);return}showPanel('venues')};
$('graphics').onclick=()=>showPanel('graphics');
$('help').onclick=()=>showPanel(mode==='ended'?'result':'help');$('restart').onclick=()=>reset();$('matchMode').onclick=()=>showPanel('modes');
$('weather').onclick=()=>{if(!canAim()||mode!=='ready')return;if(game==='daily'){announce('DAILY CONDITIONS','Clear conditions for everyone',false);return}if(started&&!practice){announce('WEATHER LOCKED','Restart to change conditions',false);return}const keys=Object.keys(WEATHER);setWeather(keys[(keys.indexOf(weather)+1)%keys.length]);updateHUD()};
function step(dt,wallDt=dt){
  if(paused)return;if(mode==='replay'){replay.t+=dt*replay.speed;$('replayProgress').style.transform='scaleX('+clamp((replay.t+replay.lead)/(replay.end+replay.lead),0,1)+')';if(replay.t>=replay.end)endReplay();return}stateTime+=dt;actorTime+=dt;ignitionAge+=dt;if(mode==='flight'||mode==='result')kickAge+=dt;
  if(started&&timed()&&mode!=='ended'){clock=Math.max(0,clock-wallDt);if(clock<=0&&mode==='ready'){mode='ended';showPanel('result')}updateHUD()}
  updatePressure();
  if(curveHeld&&canAim()&&!noCurve())addCurve(curveHeld,dt*.83);
  if(mode==='cpuReady'&&stateTime>=READY_TIME){
   runup={a:defense.a,t:0,duration:RUNUP_TIMES[selected]};mode='striking';stateTime=0;updateControls()
  }
  if(cpuTurn&&defense&&['cpuReady','striking','flight'].includes(mode)){
   if(!defense.locked){defense.base=moveKeeper(defense.base,defense.move,dt);Object.assign(keeper,standingPlan(defense.base))}
   setKeeperPose(keeperAt(defenseClock()));updateDefenseHUD()
  }else if(mode==='ready'){
   const info=KEEPER_TYPES[keeper.kind];keeper.x=Math.sin(stateTime*(1.15+goals*.025)+keeper.phase)*info.idle+keeper.shift;keeper.pose=0;
   if(!pressure&&keeper.kind==='showman'&&stateTime>2.4&&!taunted){taunted=true;$('keeperHint').textContent='COME ON THEN!';sound('pressure',.45)}
  }
  if(mode==='charging'){
    charge.elapsed=Math.max(charge.elapsed,(performance.now()-charge.time)/1000);charge.power=chargePower(charge.elapsed);
    keeper.pose=1;keeper.ky=.42;if(!cpuTurn&&keeper.kind==='showman')keeper.x=Math.sin(actorTime*2.5+keeper.phase)*.22+keeper.shift;
    if(clock<=0&&timed()){releaseCharge()}else updatePower(charge.power)
  }
  if(mode==='striking'){runup.t+=dt;keeper.pose=1;if(!cpuTurn&&keeper.kind==='showman')keeper.x=Math.sin(actorTime*2.5+keeper.phase)*.22+keeper.shift;if(runup.t>=runup.duration)fire(runup.a)}
  else if(mode==='flight'){shot.t=Math.min(shot.t+(cpuTurn?Math.min(.11,dt):Math.max(dt,Math.min(.35,wallDt))),shot.travel);const k=keeperAt(shot.t);setKeeperPose(k);if(keeper.kind==='gambler'&&k.f>.18){$('keeperHint').textContent='COMMITTED '+(keeper.dir<0?'LEFT':'RIGHT')+'!'}if(shot.t>=shot.travel)resolve()}
  if(mode==='result'){shot.impact+=dt;if(shot.finish&&!shot.netSound&&shot.finish.events.some(e=>shot.impact>=e.t)){shot.netSound=true;sound(shot.type==='panenka'?'softNet':'net',shot.hot?1.35:1);if(shot.hot){sound('fireNet',shot.type==='panenka'?.65:1);fireKickShake('fire-net-impact')}}setKeeperPose(keeperAt(shot.travel+shot.impact));if(cpuTurn)updateDefenseHUD();if(stateTime>=(shot.replayEligible?1.60:1.22))advanceRound()}
  if(resultMessageTimer>0){resultMessageTimer-=dt;if(resultMessageTimer<=0)$('message').classList.remove('show')}
  particles=particles.filter(p=>{p.x+=dt*p.vx;p.y+=dt*p.vy;p.vy+=dt*230;p.life-=dt;return p.life>0})
}
function advanceRound(){
 $('watchReplay').hidden=true;
 if(duel()){if(duelWinner){mode='ended';showPanel('result');return}const nextCpu=!cpuTurn;nextTarget(nextCpu);if(!nextCpu){selected='driven';curve=0;updateControls()}return}
 if((rules().lives&&misses>=rules().lives)||(timed()&&clock<=0)){mode='ended';showPanel('result')}else nextTarget()
}
function startReplay(){if(mode!=='result'||paused||!shot?.replayEligible)return;$('watchReplay').hidden=true;coldBreath.reset();clearFireKick();const lead=RUNUP_TIMES[shot.type];replay={t:-lead,lead,end:shot.travel+.68,speed:shot.hot?.45:.66};$('replayRate').textContent='SLOW MOTION · '+replay.speed+'×';mode='replay';updatePressure(true);$('message').classList.remove('show');$('arena').classList.add('replaying');$('replayHUD').hidden=false;$('replayMeta').textContent=(shot.hot?HEAT[shot.heat].label+' · ':'')+(shot.surge?'HEAT STRIKE':shot.banana?'BANANA CURL':shot.knuckle?'KNUCKLEBALL':shot.quality==='perfect'?'PERFECT STRIKE':SHOTS[shot.type].label)+' · '+shot.speed+' KM/H';$('replayProgress').style.transform='scaleX(0)';updateControls()}
function endReplay(){if(mode!=='replay')return;replay=null;$('replayHUD').hidden=true;$('arena').classList.remove('replaying');advanceRound()}
$('skipReplay').onclick=endReplay;
$('watchReplay').onclick=startReplay;
function kickTurf(){
 if(!world?.ready)return;let p=world.ballPoint({x:0,y:0,curve:0,type:'driven'},0);p.y=.025;weatherFX.kick(p,performance.now()/1000,document.documentElement.dataset.graphics);
}
function goldTarget(now){if(cpuTurn||!target||!['ready','charging','striking','flight'].includes(mode))return;let [x,y]=pxy(target.x,target.y);let r=Math.max(8,g.h*.11);let pulse=(Math.sin(now*4)+1)/2;ctx.save();ctx.fillStyle='rgba(255,210,61,.12)';ctx.strokeStyle='rgba(255,220,100,.35)';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,r*1.31+pulse*3,0,TAU);ctx.stroke();ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();ctx.strokeStyle='#ffda57';ctx.shadowColor='#ffc946';ctx.shadowBlur=11;ctx.lineWidth=2;ctx.setLineDash([r*.46,r*.24]);ctx.stroke();ctx.setLineDash([]);ctx.shadowBlur=0;ctx.fillStyle='#ffe491';ctx.beginPath();ctx.arc(x,y,2.1,0,TAU);ctx.fill();if(g.h>73){ctx.font='800 '+Math.max(10,g.h*.049)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillStyle='#ffe27a';ctx.shadowColor='#000';ctx.shadowBlur=5;ctx.fillText('+125',x,y-r-5)}ctx.restore()}
function traj(a,t){
 let p=world.ballPoint(a,t);let [x,y]=world.project(p.x,p.y,p.z);
 return {x,y,r:g.br};
}
function drawAim(now){
 if(!canAim())return;let p=mode==='charging'?charge.power:(SHOTS[selected].low+SHOTS[selected].high)*.5;
 let a=makeShot({aim,power:p,curve,type:selected,...shotArgs()}),[tx,ty]=pxy(aim.x,aim.y),[lx,ly]=pxy(a.x,a.y);
 ctx.save();
 // A faint flight preview plus fixed launch target and predicted landing marker.
 ctx.strokeStyle=a.hot?HEAT[a.heat].color+'b0':'rgba(230,255,198,.57)';ctx.lineWidth=1.6;ctx.setLineDash([4,7]);ctx.beginPath();for(let i=0;i<=20;i++){let q=traj(a,i/20);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y)}ctx.stroke();ctx.setLineDash([]);
 let r=Math.max(8,g.h*.065);let col=mode==='charging'&&a.quality==='over'?'#ff9d83':a.hot?HEAT[a.heat].color:'#d5ffad';
 ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.arc(tx,ty,r,0,TAU);ctx.stroke();
 path([[tx-r-5,ty],[tx-r+1,ty]],col,1.6);path([[tx+r-1,ty],[tx+r+5,ty]],col,1.6);path([[tx,ty-r-5],[tx,ty-r+1]],col,1.6);path([[tx,ty+r-1],[tx,ty+r+5]],col,1.6);
 ctx.fillStyle=col;ctx.beginPath();ctx.arc(tx,ty,2,0,TAU);ctx.fill();
 if(Math.hypot(lx-tx,ly-ty)>r*.72){ctx.strokeStyle='#90def7';ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(lx,ly,r*.75,0,TAU);ctx.stroke();ctx.setLineDash([])}
 ctx.restore()
}
function draw(now){
 ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);
 if(!world?.ready||!keeper)return;
 world.setKeeperProfile(cpuTurn?HUMAN_KEEPER:KEEPER_TYPES[keeper.kind],keeper.kind);world.setStrikerTeam(cpuTurn);
 if(mode==='replay'&&replay){
  const rt=replay.t,rm=rt<0?'striking':rt<shot.travel?'flight':'result',shown={...shot,t:clamp(rt,0,shot.travel),impact:Math.max(0,rt-shot.travel)};
  world.actorStriker({mode:rm,time:rt+1,replay:true,run:clamp(1+Math.min(0,rt)/RUNUP_TIMES[shot.type],0,1),kick:Math.max(0,rt),outcome:rt>=shot.travel?'goal':null,type:shot.type,aimX:shot.aimX,power:shot.power,curve:shot.curve});
  const k=keeperAt(Math.max(0,rt));world.actorKeeper({x:k.x,ky:k.y,f:k.f,dir:keeper.dir,age:k.age,duration:keeper.duration,time:rt+2,active:true,kind:keeper.kind,vertical:k.vertical,crouch:k.crouch,dy:keeper.dy});
  world.setFireball(shot.heat);const b=world.ballState(shown,rm);world.render(b);if(shot.hot)drawHeat(ctx,world,b,rm==='striking'?null:shown,now,Infinity,shot.heat);if(rm==='flight'||rm==='result')drawSpecial(ctx,world,shown,b,now);weatherFX.draw(ctx,world,now,W,H,false);return;
 }
 let active=['charging','striking','flight','result','ended'].includes(mode);
 world.actorStriker({mode:mode==='cpuReady'?'ready':mode,time:now,elapsed:charge?.elapsed||0,run:runup?runup.t/runup.duration:0,kick:kickAge,outcome:shot?.outcome,type:selected,opponent:cpuTurn,aimX:runup?.a.aimX??shot?.aimX??aim.x,power:runup?.a.power??shot?.power??.75,curve:runup?.a.curve??shot?.curve??curve});
 world.actorKeeper({x:keeper.x,ky:keeper.ky,f:keeper.jump,dir:keeper.dir,age:keeper.age,duration:keeper.duration,time:actorTime,active,kind:keeper.kind,vertical:keeper.vertical,crouch:keeper.crouch,dy:keeper.dy,contact:shot?.save,impact:shot?.impact||0,velocity:Math.cos(stateTime*1.15+keeper.phase)});
 let level=['ready','charging','striking','cpuReady'].includes(mode)?heat():shot?.hot&&(mode==='flight'||shot.outcome==='goal')?shot.heat:0,hot=level>0;world.setFireball(level);let b=world.ballState(shot,mode);world.render(b);coldBreath.draw(ctx,world,now,{cold:world.coldVenue||weather==='snow',emit:!paused&&(mode==='ready'||mode==='charging'||mode==='cpuReady')});if(hot)drawHeat(ctx,world,b,['flight','result','ended'].includes(mode)?shot:null,now,ignitionAge,level);
 if(['flight','result'].includes(mode))drawSpecial(ctx,world,shot,b,now);
 world.realism?.drawFlashes(ctx,now,!!pressure||mode==='result');
 weatherFX.draw(ctx,world,now,W,H,mode==='striking'||mode==='flight');
 goldTarget(now);drawAim(now);
 if(mode==='flight'&&shot&&!hot&&!shot.knuckle&&!shot.banana){
   let p=world.project(b.p.x,b.p.y,b.p.z);trails.push(p);if(trails.length>10)trails.shift();
   ctx.save();ctx.lineWidth=1.7;ctx.strokeStyle='#e4ffe57a';ctx.beginPath();trails.forEach((q,i)=>i?ctx.lineTo(...q):ctx.moveTo(...q));ctx.stroke();ctx.restore()
 }
 for(let p of particles){ctx.save();ctx.globalAlpha=clamp(p.life*2,0,1);ctx.fillStyle=p.color;ctx.translate(p.x,p.y);ctx.rotate(p.x*.06+p.y*.05);ctx.fillRect(-p.size*.5,-p.size*.5,p.size,p.size*1.8);ctx.restore()}
}
function loop(ms){let elapsed=lastNow?(ms-lastNow)/1000:0;let dt=Math.min(.15,elapsed);lastNow=ms;if(!document.hidden&&world?.ready)step(dt,Math.min(1,elapsed));draw(ms/1000);requestAnimationFrame(loop)}
reset(modeFromLink);resize();requestAnimationFrame(loop);
