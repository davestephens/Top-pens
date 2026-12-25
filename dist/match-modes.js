// Independent deterministic streams keep the daily target schedule identical
// even when players choose different shot techniques and keeper outcomes.
export const MODES={
 score:{label:'Score attack',description:'60 seconds · three chances · goals earn time',timed:true,lives:3},
 survival:{label:'Survival',description:'No clock · one miss ends your run',timed:false,lives:1},
 shootout:{label:'Shootout',description:'Shoot and control the keeper · five penalties each',timed:false,lives:0},
 clutch:{label:'Last Minute',description:'4–4 in sudden death · score and save to win',timed:false,lives:0},
 daily:{label:'Daily challenge',description:'Same targets and keepers for every player today',timed:true,lives:3},
 practice:{label:'Practice',description:'Unlimited penalties · no pressure',timed:false,lives:0}
};
export const dayKey=(d=new Date())=>d.toISOString().slice(0,10);
export function hashSeed(s){let h=2166136261;for(const ch of String(s)){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0||1}
export function stream(seed,round,channel){let a=hashSeed(seed+':'+round+':'+channel);return()=>{a=(Math.imul(a,1664525)+1013904223)>>>0;return a/4294967296}}
export function targetFor(seed,round){
 const slots=[[-.76,.77],[.76,.77],[-.78,.28],[.78,.28],[-.52,.59],[.52,.59],[0,.84]];
 // Uniform nonrepeating sequence by shuffled seven-shot bags. Boundary swap
 // prevents consecutive repeats without consulting mutable gameplay history.
 const bagIndex=Math.floor(round/slots.length),i=round%slots.length;
 function bag(n){let a=slots.map((_,i)=>i),r=stream(seed,n,'target-bag');for(let k=a.length-1;k>0;k--){let j=Math.floor(r()*(k+1));[a[k],a[j]]=[a[j],a[k]]}return a}
 const b=bag(bagIndex);
 if(bagIndex>0&&b[0]===bag(bagIndex-1).at(-1))[b[0],b[1]]=[b[1],b[0]];
 return {x:slots[b[i]][0],y:slots[b[i]][1],pulse:0}
}
export const countGoals=a=>a.filter(Boolean).length;
export function shootoutResult(player,cpu){
 const p=countGoals(player),c=countGoals(cpu);
 if(player.length<=5&&cpu.length<=5){
  if(p>c+Math.max(0,5-cpu.length))return 'win';
  if(c>p+Math.max(0,5-player.length))return 'lose';
 }
 if(player.length===cpu.length&&player.length>=5&&p!==c)return p>c?'win':'lose';
 return null
}
export function bestKey(game,date=dayKey()){
 return game==='score'?'lm-precision-best':game==='daily'?'tp-daily-'+date:'tp-best-'+game
}
export function cpuChoice(seed,n){
 const r=stream(seed,n,'opponent-shot'),type=r()<.13?'panenka':r()<.32?'finesse':'driven';
 const side=r()<.5?-1:1,center=type==='panenka'||r()<.19,high=r()<.49;
 const target=center?(r()-.5)*.16:side*(.66+r()*.17),curve=type==='finesse'&&!center?side*(.22+r()*.36):0;
 return {type,aim:{x:target-curve*.34,y:high?.70+r()*.12:.13+r()*.16},curve,quality:r()};
}

// Decide which penalties actually carry consequences instead of applying a
// "pressure" effect on every kick. For match point we test both exact outcomes.
export function pressureScenario({game,clock=60,misses=0,streak=0,player=[],cpu=[],cpuTurn=false,started=false}){
 if(game==='shootout'||game==='clutch'){
  const yes=cpuTurn?shootoutResult(player,[...cpu,true]):shootoutResult([...player,true],cpu),
   no=cpuTurn?shootoutResult(player,[...cpu,false]):shootoutResult([...player,false],cpu);
  if(cpuTurn){
   if(no==='win')return {title:'SAVE TO WIN',detail:'Keep it out and the shootout is yours',kind:'win'};
   if(yes==='lose')return {title:'MUST SAVE',detail:'Keep this penalty out to stay alive',kind:'survive'};
  }else{
   if(yes==='win')return {title:'WINNING PENALTY',detail:'Score and the shootout is yours',kind:'win'};
   if(no==='lose')return {title:'MUST SCORE',detail:'Miss and you are out',kind:'survive'};
  }
  if(player.length>=5&&cpu.length>=5)return {title:'SUDDEN DEATH',detail:cpuTurn?'One save could change everything':'Put the pressure on the opposition',kind:'sudden'};
  if(Math.max(player.length,cpu.length)>=4&&Math.abs(countGoals(player)-countGoals(cpu))<=1)return {title:'DECISIVE ROUND',detail:cpuTurn?'A crucial save':'Make this penalty count',kind:'sudden'};
 }
 if(!started||game==='practice')return null;
 if((game==='daily'||game==='score')&&clock<=10)return {title:'LAST SECONDS',detail:'A goal earns extra time',kind:'survive'};
 if((game==='daily'||game==='score')&&misses===2)return {title:'LAST CHANCE',detail:'One more miss ends the run',kind:'survive'};
 if([4,9,14].includes(streak))return {title:'ONE GOAL FROM '+(streak===4?'FIRE':streak===9?'OVERDRIVE':'UNSTOPPABLE'),detail:'Keep your streak alive',kind:'heat'};
 if(game==='survival'&&streak>=5)return {title:'PERFECT RUN',detail:'One miss ends your streak',kind:'survive'};
 return null
}
