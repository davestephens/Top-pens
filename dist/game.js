import {World,V,GOAL,R,clamp,mix} from './world.js';
import {freshBall,launch,stepBall} from './physics.js';
const $=id=>document.getElementById(id), canvas=$('scene'),random=(a,b)=>mix(a,b,Math.random());
let world;
try{world=new World(canvas)}catch(e){$('loading').innerHTML='<h2>3D graphics could not start</h2><p>This game needs a browser with WebGL enabled.</p>';throw e}
const config={
 rookie:{spread:.055,react:.095,aiGuess:.47,aiError:.50,oppError:.29,oppPower:66,tell:.50},
 pro:{spread:.11,react:.095,aiGuess:.68,aiError:.30,oppError:.15,oppPower:79,tell:.29},
 legend:{spread:.165,react:.055,aiGuess:.85,aiError:.17,oppError:.055,oppPower:88,tell:.15}
};
const names=['NORTHBANK','IRONFORD','RIVERTON'],crests=['NB','IF','RV'],stages=['QUARTER-FINAL','SEMI-FINAL','FINAL'];
let state='aim',phase='shoot',mode='cup',stage=0,level='pro',own=[],opp=[],turnTime=0,runStart=0,dive=null,ball=freshBall(),target={x:2.45,y:1.92},power=0,curve=0,gesture=null,chargeStart=0,chargeHeld=false,driver=0,cpuTarget=null,shotSpeed=0,lastResult=null,streak=0,shots=0,trail=[],frames=[],lastCapture=0,replayTime=0,replayFinal=null,paused=false,ended=false,netHitTime=-100;
let profile={unlocked:0,cups:0,best:0,sound:false};
try{profile={...profile,...JSON.parse(localStorage.getItem('last-minute-profile')||'{}')}}catch(e){}
profile.unlocked=clamp(Number(profile.unlocked)||0,0,2);
const save=()=>{try{localStorage.setItem('last-minute-profile',JSON.stringify(profile))}catch(e){}};
const audio={crowd:new Audio('audio/crowd.mp3'),kick:new Audio('audio/kick.mp3'),cheer:new Audio('audio/cheer.mp3'),groan:new Audio('audio/groan.mp3')};audio.crowd.loop=true;audio.crowd.volume=.36;audio.kick.volume=.8;audio.cheer.volume=.7;audio.groan.volume=.65;
function sound(name){if(!profile.sound)return;const a=audio[name];if(!a)return;if(name!=='crowd')a.currentTime=0;a.play().catch(()=>{})}
function soundUI(){$('audio').textContent=profile.sound?'🔊':'🔇';$('audio').setAttribute('aria-label',profile.sound?'Mute stadium sound':'Enable stadium sound')}
$('audio').addEventListener('click',()=>{profile.sound=!profile.sound;soundUI();save();if(profile.sound)sound('crowd');else Object.values(audio).forEach(a=>a.pause())});
soundUI();
function pips(values,el,current){el.replaceChildren();let a=values.length>5?values.slice(-5):values;for(let i=0;i<5;i++){let s=document.createElement('span');s.className='pip'+(i<a.length?(a[i]?' goal':' miss'):current&&i===a.length?' next':'');el.append(s)}}
function scoreboard(){
 $('stadiumName').textContent=world.setVenue(mode==='cup'?stage:profile.venue||0);$('stageName').textContent=mode==='cup'?stages[stage]:'TRAINING';
 if(mode==='training'){$('oppName').textContent='BEST';$('oppCrest').textContent='★';$('scoreText').innerHTML=streak+' <em>:</em> '+profile.best;$('roundText').textContent='STREAK';pips(own,$('homePips'),true);pips([],$('awayPips'),false)}
 else {$('oppName').textContent=names[stage];$('oppCrest').textContent=crests[stage];let a=own.filter(Boolean).length,b=opp.filter(Boolean).length,n=Math.max(phase==='shoot'?own.length+(['result','replay','finished'].includes(state)?0:1):own.length,phase==='defend'?opp.length+(['result','replay','finished'].includes(state)?0:1):opp.length,1);$('roundText').textContent=n>5?'SUDDEN DEATH '+(n-5):'KICK '+n+' / 5';$('scoreText').innerHTML=a+' <em>:</em> '+b;pips(own,$('homePips'),phase==='shoot'&&state==='aim');pips(opp,$('awayPips'),phase==='defend'&&state==='defendReady')}
}
function changePower(p){power=clamp(p,0,100);$('powerNum').textContent=Math.round(power)+'%';$('powerMark').style.left='calc('+Math.round(power)+'% - 1px)';document.querySelector('.power-zone').style.width=Math.round(power)+'%'}
function action(heading,instruction,label,disabled=false){$('actionHeading').textContent=heading;$('instruction').textContent=instruction;$('action').textContent=label;$('action').disabled=disabled}
function showResult(visible){$('result').hidden=!visible}
function resetTurn(p=phase){
 phase=p;state=p==='shoot'?'aim':'defendReady';turnTime=0;runStart=0;dive=null;ball=freshBall();target={x:2.45,y:1.92};curve=0;gesture=null;chargeHeld=false;driver=0;cpuTarget=null;shotSpeed=0;lastResult=null;ended=false;trail=[];frames=[];lastCapture=0;replayTime=0;replayFinal=null;netHitTime=-100;world.net.scale.set(1,1,1);world.setTrail([]);showResult(false);$('replayTag').hidden=true;$('replay').hidden=true;$('modal').hidden=true;
 world.setKits(p==='defend');world.poseKeeper(0,null);world.poseKicker('idle',0);world.aim.visible=p==='shoot';world.aim.position.set(target.x,target.y,.22);$('powerWrap').hidden=p==='defend';changePower(0);$('touchHint').hidden=p!=='shoot';$('touchHint').innerHTML='<span class="gesture-icon">↑</span><span>SWIPE TOWARDS THE GOAL</span>';
 $('turnPill').textContent=p==='shoot'?'YOUR PENALTY':'YOUR SAVE';if(p==='shoot')action('PLACE YOUR SHOT','Flick up to strike. Flick diagonally for the corners.','HOLD TO SHOOT');else action('TAKE YOUR POSITION','Watch the run-up. Tap or swipe towards the shot to dive.','READY TO SAVE');
 scoreboard()
}
function cupReset(s=0){mode='cup';stage=s;own=[];opp=[];resetTurn('shoot')}
function trainingReset(){mode='training';stage=0;own=[];opp=[];streak=0;shots=0;resetTurn('shoot')}
function getTarget(p){let v=world.aimFromScreen(p.x,p.y);return v&&Math.abs(v.x)<GOAL.w/2+.9&&v.y>-.3&&v.y<GOAL.h+.7?v:null}
function limitTarget(v){return{x:clamp(v.x,-4.1,4.1),y:clamp(v.y,.20,2.85)}}
function swipeTarget(start,end){
 const rect=canvas.getBoundingClientRect(),dx=end.x-start.x,dy=end.y-start.y,d=Math.hypot(dx,dy),direct=getTarget(end);
 // Direct targeting for long flicks from below the goal, angular aiming for short flicks.
 if(direct&&dy<-rect.height*.07&&start.y>rect.height*.42)return limitTarget(direct);
 const rise=Math.max(18,-dy);return limitTarget({x:dx/rise*3.35,y:clamp(.92+(-dy/rect.height)*5.2,.50,2.55)})
}
function swipePower(d,ms){let h=canvas.getBoundingClientRect().height;return clamp(48+(d/Math.max(h,180))*67+Math.min(3,d/Math.max(100,ms))*8.4,35,100)}
function updateAim(v){target=limitTarget(v);world.aim.position.set(target.x,target.y,.22)}
function beginShot(p,f,spin=0){
 if(state!=='aim'&&state!=='charge')return;
 sound('crowd');changePower(p);target=limitTarget(f);curve=clamp(spin,-1,1);gesture=null;chargeHeld=false;world.aim.visible=false;$('touchHint').hidden=true;state='run';runStart=turnTime;driver=0;frames=[];lastCapture=turnTime;action('STRIKING THE BALL','Watch the shot fly.','BALL IN PLAY',true)
}
function launchOwn(){
 let s=config[level],bad=Math.max(62-power,0,power-89),spread=s.spread+bad*.013;
 let aim={x:target.x+random(-spread,spread),y:target.y+random(-spread*.75,spread*.75)};
 if(power>94)aim.y+=(power-94)*.06;
 if(power<38)aim.y=Math.max(.14,aim.y-.27);
 shotSpeed=launch(ball,aim,power,curve);sound('kick');
 let correct=Math.random()<s.aiGuess+(mode==='cup'?stage*.06:0),sx=Math.sign(aim.x)||1,guessX=correct?aim.x+random(-s.aiError,s.aiError):-sx*random(1.65,3.1),guessY=correct?aim.y+random(-.32,.32):random(.45,1.9);
 // Keeper starts after a reaction time and can make a real interception.
 dive={x:clamp(guessX,-3.26,3.26),y:clamp(guessY,.38,2.35),start:turnTime+s.react+random(0,.10),duration:random(.32,.47),from:world.keeper.root.position.x};
 state='flight';driver=turnTime
}
function startDefense(){
 if(state!=='defendReady')return;
 sound('crowd');state='run';runStart=turnTime;frames=[];lastCapture=turnTime;
 let s=config[level],side=Math.random()<.5?-1:1,xd=Math.random()<.13?random(-.55,.55):side*random(1.55,3.35),yd=random(.40,2.26);
 if(Math.random()<.04+s.oppError*.12){xd*=1.3;yd+=random(.05,.32)}
 cpuTarget={x:xd+random(-s.oppError,s.oppError),y:yd+random(-s.oppError*.6,s.oppError*.6)};
 action('WATCH THE RUN-UP','Tap or flick in the direction of the shot.','RIVAL KICKING',true);$('turnPill').textContent='DEFEND THE GOAL'
}
function launchCPU(){let s=config[level];shotSpeed=launch(ball,cpuTarget,s.oppPower+random(-6,7),random(-.6,.6));sound('kick');world.aim.visible=false;state='flight';driver=turnTime;action('MAKE THE SAVE','React to the ball and dive.','BALL IN PLAY',true)}
function defendAt(t){
 if(phase!=='defend'||!['run','flight'].includes(state)||dive)return;
 dive={x:clamp(t.x,-3.32,3.32),y:clamp(t.y,.34,2.4),start:turnTime,duration:.33,from:world.keeper.root.position.x};
 world.aim.visible=false;action('DIVING','Your keeper has committed to the save.','BALL IN PLAY',true)
}
function capture(){
 if(turnTime-lastCapture<.025)return;lastCapture=turnTime;frames.push({t:turnTime,p:ball.p.toArray(),a:[ball.spinAngleX,ball.spinAngleY,ball.spinAngleZ],k:world.snapshotRig(world.kicker),g:world.snapshotRig(world.keeper)});if(frames.length>240)frames.shift()
}
function wonMatch(){
 const a=own.filter(Boolean).length,b=opp.filter(Boolean).length;
 if(own.length<=5&&opp.length<=5&&(a>b+5-opp.length||b>a+5-own.length))return true;
 return own.length>=5&&own.length===opp.length&&a!==b
}
function resultFor(){
 let isGoal=ball.goal,good=phase==='shoot'?isGoal:!isGoal,title,desc;
 if(isGoal){title=phase==='shoot'?(Math.abs(ball.contact?.x||0)>2.55&&(ball.contact?.y||0)>1.87?'TOP BINS!':'GOAL!'):'RIVAL SCORES';desc=shotSpeed+' km/h · '+(phase==='shoot'?'Back of the net':'Beaten by the shot')}
 else if(ball.saved){title=phase==='shoot'?'SAVED!':'WHAT A SAVE!';desc=phase==='shoot'?'Keeper got a hand to it':'You kept it out'}
 else if(ball.frame){title='WOODWORK!';desc='Off the post or bar'}
 else{title=phase==='shoot'?'MISSED!':'RIVAL MISSES!';desc='Wide of the goal'}
 return{isGoal,good,title,desc}
}
function finishShot(){
 if(ended)return;ended=true;let res=resultFor();lastResult=res;
 if(phase==='shoot')own.push(res.isGoal);else opp.push(res.isGoal);
 if(mode==='training'){shots++;streak=res.isGoal?streak+1:0;if(streak>profile.best){profile.best=streak;save()}}
 state='result';world.aim.visible=false;world.setTrail([]);$('result').className='result'+(res.good?'':' bad');$('resultTitle').textContent=res.title;$('resultDesc').textContent=res.desc;$('resultSub').textContent=res.good?'WELL PLAYED':'KEEP YOUR FOCUS';showResult(true);sound(res.good?'cheer':'groan');$('replay').hidden=frames.length<5;$('replayTag').hidden=true;
 action(res.title,res.desc,mode==='training'?'NEXT SHOT':wonMatch()?'SEE RESULT':phase==='shoot'?'DEFEND NEXT':'NEXT KICK');scoreboard()
}
function nextTurn(){
 if(mode==='training'){resetTurn('shoot');return}
 if(wonMatch()){showMatchEnd();return}resetTurn(phase==='shoot'?'defend':'shoot')
}
let modalFn=null;
function showMatchEnd(){
 state='finished';showResult(false);$('replay').hidden=true;let a=own.filter(Boolean).length,b=opp.filter(Boolean).length,win=a>b;
 if(win){profile.unlocked=Math.max(profile.unlocked,Math.min(2,stage+1));if(stage===2)profile.cups++;save()}
 $('modalKicker').textContent=win?(stage===2?'CUP CHAMPION':'MATCH WON'):'FULL TIME';$('modalTitle').textContent=win?(stage===2?'CHAMPIONS!':stages[stage]+' WON'):'KNOCKED OUT';$('modalDesc').textContent='You '+a+' – '+b+' '+names[stage]+(win&&stage<2?' · New stadium unlocked.':'');
 $('stageProgress').replaceChildren();stages.forEach((s,i)=>{let p=document.createElement('span');p.textContent=s;p.className=i<stage||win&&i===stage?'done':'';$('stageProgress').append(p)});
 $('modalAction').textContent=win?(stage===2?'PLAY ANOTHER CUP':'NEXT ROUND'):'RETRY MATCH';modalFn=()=>cupReset(win?(stage===2?0:stage+1):stage);$('modal').hidden=false;action('FULL TIME','The shootout has finished.','MATCH COMPLETE',true)
}
$('modalAction').addEventListener('click',()=>{if(modalFn)modalFn()});$('modalSecondary').addEventListener('click',openMenu);
function openMenu(){
 paused=true;gesture=null;$('menu').hidden=false;$('modal').hidden=true;$('cupCount').textContent=profile.cups;$('bestStreak').textContent=profile.best;$('level').value=level;
 const venue=$('venue');Array.from(venue.options).forEach((o,i)=>{o.disabled=i>profile.unlocked;o.textContent=['Harbour Ground','Floodlight Arena','Crown Stadium'][i]+(o.disabled?' (locked)':'')});venue.value=String(clamp(profile.venue||0,0,profile.unlocked));$('resume').textContent=state==='finished'?'MATCH RESULT':'RESUME MATCH'
}
function closeMenu(){paused=false;$('menu').hidden=true;if(state==='finished')$('modal').hidden=false}
$('optionsBtn').addEventListener('click',()=>{if($('menu').hidden)openMenu();else closeMenu()});$('resume').addEventListener('click',()=>{level=$('level').value;closeMenu()});$('newCup').addEventListener('click',()=>{level=$('level').value;closeMenu();cupReset(0)});$('practice').addEventListener('click',()=>{level=$('level').value;profile.venue=Number($('venue').value);save();closeMenu();trainingReset()});
$('full').addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch(e){}});if(!document.documentElement.requestFullscreen)$('full').hidden=true;
function startReplay(){
 if(state!=='result'||frames.length<5)return;
 replayFinal={p:ball.p.clone(),angles:[ball.spinAngleX,ball.spinAngleY,ball.spinAngleZ],kick:world.snapshotRig(world.kicker),keep:world.snapshotRig(world.keeper),t:turnTime};state='replay';replayTime=0;showResult(false);$('replay').hidden=true;$('replayTag').hidden=false;$('action').textContent='SKIP REPLAY';$('action').disabled=false;$('instruction').textContent='Slow motion from the sideline.';world.setTrail([])
}
function stopReplay(){
 if(state!=='replay')return;
 ball.p.copy(replayFinal.p);[ball.spinAngleX,ball.spinAngleY,ball.spinAngleZ]=replayFinal.angles;world.restoreRig(world.kicker,replayFinal.kick);world.restoreRig(world.keeper,replayFinal.keep);turnTime=replayFinal.t;state='result';$('replayTag').hidden=true;$('replay').hidden=false;showResult(true);action(lastResult.title,lastResult.desc,mode==='training'?'NEXT SHOT':wonMatch()?'SEE RESULT':phase==='shoot'?'DEFEND NEXT':'NEXT KICK')
}
$('replay').addEventListener('click',startReplay);
function coordinates(e){let r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
function beginGesture(p,id){
 if(paused)return false;if(state==='aim'||phase==='defend'&&['run','flight'].includes(state)){gesture={start:p,last:p,time:performance.now(),id,points:[p]};return true}return false
}
function moveGesture(p,id){
 if(!gesture||id!==gesture.id)return;gesture.last=p;gesture.points.push(p);
 if(phase==='shoot'){let d=Math.hypot(p.x-gesture.start.x,p.y-gesture.start.y);if(d>10){let v=swipeTarget(gesture.start,p);updateAim(v);changePower(swipePower(d,performance.now()-gesture.time));$('touchHint').innerHTML='<span class="gesture-icon">↑</span><span>RELEASE TO STRIKE</span>'}}
}
function endGesture(p,id){
 if(!gesture||id!==gesture.id)return;let g=gesture;gesture=null;let dx=p.x-g.start.x,dy=p.y-g.start.y,d=Math.hypot(dx,dy),dt=performance.now()-g.time;
 if(phase==='defend'){let v=getTarget(p);if(!v)v={x:clamp(dx/Math.max(22,Math.abs(dy))*3.1,-3.35,3.35),y:clamp(1.15+(-dy/canvas.clientHeight)*3.9,.35,2.4)};defendAt(v);return}
 if(d<15||dy>-10){let v=getTarget(p);if(v)updateAim(v);changePower(0);$('touchHint').innerHTML='<span class="gesture-icon">↑</span><span>SWIPE TOWARDS THE GOAL</span>';return}
 let v=swipeTarget(g.start,p),mid=g.points[Math.floor(g.points.length/2)],spin=mid?clamp((mid.x-(g.start.x+dx*.5))/Math.max(20,canvas.clientWidth*.10),-1,1):0;
 beginShot(swipePower(d,dt),v,spin)
}
function cancelGesture(){gesture=null;if(state==='aim'){changePower(0);$('touchHint').innerHTML='<span class="gesture-icon">↑</span><span>SWIPE TOWARDS THE GOAL</span>'}}
if(window.PointerEvent){
 canvas.addEventListener('pointerdown',e=>{if(e.isPrimary===false)return;if(beginGesture(coordinates(e),e.pointerId)){try{canvas.setPointerCapture(e.pointerId)}catch(err){}e.preventDefault()}});
 canvas.addEventListener('pointermove',e=>{if(e.isPrimary===false)return;moveGesture(coordinates(e),e.pointerId);if(gesture)e.preventDefault()});
 canvas.addEventListener('pointerup',e=>{if(e.isPrimary===false)return;endGesture(coordinates(e),e.pointerId);e.preventDefault()});
 canvas.addEventListener('pointercancel',cancelGesture);canvas.addEventListener('lostpointercapture',()=>{if(gesture)cancelGesture()})
}else{
 canvas.addEventListener('touchstart',e=>{let t=e.changedTouches[0];if(t&&beginGesture(coordinates(t),t.identifier))e.preventDefault()},{passive:false});canvas.addEventListener('touchmove',e=>{let t=[...e.changedTouches].find(k=>k.identifier===gesture?.id);if(t)moveGesture(coordinates(t),t.identifier);e.preventDefault()},{passive:false});canvas.addEventListener('touchend',e=>{let t=[...e.changedTouches].find(k=>k.identifier===gesture?.id);if(t)endGesture(coordinates(t),t.identifier);e.preventDefault()},{passive:false});canvas.addEventListener('touchcancel',cancelGesture,{passive:false})
}
function startCharge(){if(state!=='aim')return;sound('crowd');state='charge';chargeStart=performance.now();chargeHeld=true;changePower(0);action('TIME YOUR RELEASE','Release in the lime zone for the best accuracy.','RELEASE TO SHOOT');$('touchHint').hidden=true}
function meterAt(){let q=((performance.now()-chargeStart)/10.6)%200;return q>100?200-q:q}
function releaseCharge(){if(state==='charge'){chargeHeld=false;beginShot(meterAt(),target,0)}}
const kickButton=$('action');
kickButton.addEventListener('pointerdown',e=>{if(state==='aim'){e.preventDefault();try{kickButton.setPointerCapture(e.pointerId)}catch(err){}startCharge()}});
kickButton.addEventListener('pointerup',e=>{if(state==='charge'){e.preventDefault();releaseCharge()}});
kickButton.addEventListener('pointercancel',()=>{if(state==='charge'){state='aim';chargeHeld=false;$('touchHint').hidden=false;changePower(0);action('PLACE YOUR SHOT','Flick up to strike. Flick diagonally for the corners.','HOLD TO SHOOT')}});
kickButton.addEventListener('click',()=>{if(paused)return;if(state==='defendReady')startDefense();else if(state==='result')nextTurn();else if(state==='replay')stopReplay();else if(state==='aim')startCharge();else if(state==='charge')releaseCharge()});
let spaceDown=false;
document.addEventListener('keydown',e=>{
 if(paused||e.target.tagName==='SELECT')return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();
  if(state==='aim'||state==='charge'){let v={...target};if(e.key==='ArrowLeft')v.x-=.22;if(e.key==='ArrowRight')v.x+=.22;if(e.key==='ArrowUp')v.y+=.17;if(e.key==='ArrowDown')v.y-=.17;updateAim(v)}
  else if(phase==='defend'&&['run','flight'].includes(state)){defendAt({x:e.key==='ArrowLeft'?-2.65:e.key==='ArrowRight'?2.65:0,y:e.key==='ArrowUp'?2.1:e.key==='ArrowDown'?.5:1.25})}
 }else if(e.code==='Space'&&(!['BUTTON','INPUT'].includes(e.target.tagName)||e.target===kickButton)){e.preventDefault();if(e.repeat)return;if(state==='aim'){spaceDown=true;startCharge()}else if(state==='defendReady')startDefense();else if(state==='result')nextTurn();else if(state==='replay')stopReplay()}
});
document.addEventListener('keyup',e=>{if(e.code==='Space'&&spaceDown){spaceDown=false;releaseCharge()}});
const fixed=1/120;let last=performance.now(),acc=0;
function update(dt){
 turnTime+=dt;
 if(state==='aim'||state==='charge'||state==='defendReady'){world.poseKicker('idle',turnTime);world.poseKeeper(turnTime,null);if(state==='charge')changePower(meterAt())}
 else if(state==='run'){
  let duration=phase==='shoot'?.54:.94,q=clamp((turnTime-runStart)/duration,0,1);world.poseKicker('run',turnTime,q);world.poseKeeper(turnTime,dive);capture();
  if(phase==='defend'&&cpuTarget&&q>1-config[level].tell/duration&&!dive){world.aim.visible=true;world.aim.position.set(cpuTarget.x,cpuTarget.y,.22)}
  if(q>=1){if(phase==='shoot')launchOwn();else launchCPU()}
 }
 else if(state==='flight'){
  world.poseKicker('strike',turnTime,clamp((turnTime-driver)/.7,0,1));world.poseKeeper(turnTime,dive);const oldGoal=ball.goal;stepBall(ball,dt,world.keeper);
  if(ball.goal&&!oldGoal)netHitTime=turnTime;
  if(ball.age<.6&&trail.length<16&&Math.floor(turnTime*90)%2===0)trail.push(ball.p.clone());
  else if(trail.length&&Math.floor(turnTime*70)%3===0)trail.shift();
  if(ball.goal){let p=turnTime-netHitTime;world.net.scale.z=1+Math.max(0,Math.sin(p*19))*Math.exp(-p*6)*.14}
  capture();if(!ball.active)finishShot()
 }else if(state==='result'){world.poseKeeper(turnTime,dive);world.net.scale.z=1}
}
function replay(dt){
 replayTime+=dt*.56;let first=frames[0],time=first.t+replayTime,lastFrame=frames[frames.length-1];
 if(time>=lastFrame.t){stopReplay();return}
 let j=frames.findIndex(f=>f.t>=time);if(j<1)j=1;let a=frames[j-1],b=frames[j],u=clamp((time-a.t)/Math.max(.0001,b.t-a.t),0,1);
 ball.p.set(...a.p.map((x,i)=>mix(x,b.p[i],u)));[ball.spinAngleX,ball.spinAngleY,ball.spinAngleZ]=a.a.map((x,i)=>mix(x,b.a[i],u));
 const blend=(aa,bb)=>aa.map((q,i)=>q.map((v,k)=>mix(v,bb[i][k],u)));world.restoreRig(world.kicker,blend(a.k,b.k));world.restoreRig(world.keeper,blend(a.g,b.g))
}
function loop(now){
 let dt=Math.min(.25,(now-last)/1000);last=now;
 if(!paused){
  if(state==='replay'){replay(dt);acc=0}
  else{acc+=dt;while(acc>=fixed){update(fixed);acc-=fixed}}
 }
 world.cameraFrame(dt,ball.p,state==='replay'?'replay':state==='result'?'settle':state,replayTime*.5);world.setTrail(state==='flight'?trail:[]);world.render(ball);requestAnimationFrame(loop)
}
new ResizeObserver(()=>world.resize()).observe(canvas.parentElement);window.addEventListener('resize',()=>world.resize());
cupReset();$('loading').hidden=true;requestAnimationFrame(loop);
