import * as T from './vendor/three.module.js';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {clone} from './vendor/utils/SkeletonUtils.js';
import {motionBones,strikerMotions} from './striker-motion.js';
import {idleMotion,idleBlend} from './striker-idle.js?v=16';
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),smooth=x=>x*x*(3-2*x);
function paint(m,hex){m.color.setHex(hex);m.needsUpdate=true}
export async function loadFootballPack(progress){
 const response=await fetch('game-assets/football-world.pack');if(!response.ok)throw Error('Football resource download failed');
 let bytes=await response.arrayBuffer();
 if(new Uint8Array(bytes)[0]===31&&new Uint8Array(bytes)[1]===139){
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));bytes=await new Response(stream).arrayBuffer()
 }
 const size=new DataView(bytes).getUint32(0,true),header=JSON.parse(new TextDecoder().decode(bytes.slice(4,4+size)));
 let offset=4+size,out={};const loader=new GLTFLoader();
 for(let entry of header){const b=bytes.slice(offset,offset+entry.size);offset+=entry.size;out[entry.name]=await loader.parseAsync(b,'');if(progress)progress(entry.name)}
 return out
}
function jerseyDecal(number){
 const c=document.createElement('canvas');c.width=c.height=512;const ctx=c.getContext('2d');ctx.clearRect(0,0,512,512);ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillStyle='#f7f8ef';ctx.strokeStyle='#162a39';ctx.lineJoin='round';ctx.lineWidth=8;ctx.font='900 45px Arial';ctx.strokeText(number===1?'KEEPER':'TOP PEN’S',256,98);ctx.fillText(number===1?'KEEPER':'TOP PEN’S',256,98);ctx.font='900 220px Arial';ctx.lineWidth=9;ctx.strokeText(String(number),256,276);ctx.fillText(String(number),256,276);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.flipY=false;return t
}
function customise(model,keeper){
 const materials=new Map(),colors=keeper?{Shirt:0xfab729,Shirt_Panel:0x263957,Shirt_Trim:0x263957,Shorts:0x172838,Shorts_Trim:0xfab729,Socks:0xfab729,Sock_Band:0x202e3c,Boot_Accent:0xfab729,Hair:0x432a1c,Skin:0x966341,Soccer_Headband:0x584627,WristTape:0x253548}:{Shirt:0x1486ba,Shirt_Panel:0x0e527c,Shirt_Trim:0xdaf6fa,Shorts:0x172d4b,Shorts_Trim:0x1a87b0,Socks:0x1686b4,Sock_Band:0xc8e5f3,Boots:0xdcebe6,Boot_Accent:0x1d6a93,Sole:0x223e46,Soccer_Headband:0x182332,WristTape:0xe3f5f1};
 model.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;let orig=o.material;if(!materials.has(orig)){
  const m=orig.clone(),key=orig.name.replace(/_\d+$/,'');
  if(colors[key]!==undefined)paint(m,colors[key]);if(key==='Jersey_Decal'){m.map=jerseyDecal(keeper?1:10);m.transparent=true;m.alphaTest=.30;m.depthWrite=false;o.userData.softwareSkip=true}
  materials.set(orig,m)
 }o.material=materials.get(orig);if(o.material.name==='Jersey_Decal')o.userData.softwareSkip=true});
 const sb=model.getObjectByName('SoccerBall');if(sb)sb.visible=false
}
function appendGloves(model,gloveScene){
 const bodyMeshes=[];model.traverse(o=>{if(o.isSkinnedMesh)bodyMeshes.push(o)});const main=bodyMeshes.find(m=>m.name.includes('Body'))||bodyMeshes[0];if(!main)return;
 const skeleton=main.skeleton,indexByName=new Map(skeleton.bones.map((b,i)=>[b.name,i]));
 const gloves=[];gloveScene.traverse(o=>{if(o.isSkinnedMesh)gloves.push(o)});
 for(let original of gloves){
  for(let left of [false,true]){
   let geo=original.geometry.clone(),j=geo.attributes.skinIndex,position=geo.attributes.position,normal=geo.attributes.normal;
   if(left){for(let i=0;i<position.count;i++){position.setX(i,-position.getX(i));if(normal)normal.setX(i,-normal.getX(i))}
    if(geo.index){const a=geo.index.array;for(let i=0;i<a.length;i+=3){let t=a[i+1];a[i+1]=a[i+2];a[i+2]=t}geo.index.needsUpdate=true}
    else{for(let a of Object.values(geo.attributes)){for(let i=0;i<a.count;i+=3)for(let k=0;k<a.itemSize;k++){let p=(i+1)*a.itemSize+k,q=(i+2)*a.itemSize+k,t=a.array[p];a.array[p]=a.array[q];a.array[q]=t}}}
   }
   for(let i=0;i<j.count;i++)for(let k=0;k<4;k++){let n=original.skeleton.bones[j.array[i*4+k]].name;if(left)n=n.replace(/_R$/,'_L');j.array[i*4+k]=indexByName.get(n)??0}
   j.needsUpdate=true;geo.computeBoundingSphere();let m=original.material.clone();if(m.name==='Glove_Back')paint(m,0xf3eee3);if(m.name==='Glove_Cuff')paint(m,0x263a47);
   const mesh=new T.SkinnedMesh(geo,m);mesh.name='Keeper_Glove_'+(left?'L':'R')+'_'+m.name;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
   main.parent.add(mesh);mesh.bind(skeleton,main.bindMatrix.clone())
  }
 }
}
export function createImportedPlayer(scene,asset,glove,keeper=false){
 const wrapper=new T.Group();wrapper.userData.live=true;const model=clone(asset.scene);wrapper.add(model);scene.add(wrapper);customise(model,keeper);
 if(keeper)appendGloves(model,glove.scene);
 const root=model.getObjectByName('root'),bones={};model.traverse(o=>{if(o.isBone)bones[o.name]=o});const clips=new Map(asset.animations.map(c=>[c.name,c]));
 // Explicitly sample every authored transform before applying IK. AnimationMixer
 // caches unchanged tracks, so a procedural bone edit could otherwise persist
 // into the following frame. Direct interpolants make each pose deterministic.
 const samples=new Map();
 for(const [name,clip] of clips){
  samples.set(name,clip.tracks.map(track=>{
   const binding=T.PropertyBinding.create(model,track.name);binding.bind();
   return {binding,interpolant:track.createInterpolant(new Float32Array(track.getValueSize()))}
  }))
 }
 function pose(name,t){
  const clip=clips.get(name),tracks=samples.get(name);if(!tracks)return;
  t=clamp(t,0,Math.max(0,clip.duration-.0001));
  for(const track of tracks)track.binding.setValue(track.interpolant.evaluate(t),0);
  wrapper.updateMatrixWorld(true)
 }
 function localAim(name,direction,w=1){
  let b=bones[name];if(!b)return;b.parent.updateWorldMatrix(true,false);let desired=direction.clone().applyQuaternion(wrapper.quaternion).applyQuaternion(b.parent.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
  let axis=v(0,1,0).applyQuaternion(b.quaternion).normalize(),delta=new T.Quaternion().setFromUnitVectors(axis,desired),rot=delta.multiply(b.quaternion.clone());b.quaternion.slerp(rot,w);b.updateWorldMatrix(false,true)
 }
 function mixPose(a,ta,b,tb,weight,lockFirst=false){
  pose(a,ta);if(lockFirst){root.position.x=0;root.position.z=0}
  const before=Object.values(bones).map(b=>[b.position.clone(),b.quaternion.clone()]);
  pose(b,tb);Object.values(bones).forEach((bone,i)=>{bone.position.lerp(before[i][0],1-weight);bone.quaternion.slerp(before[i][1],1-weight)});
  wrapper.updateMatrixWorld(true)
 }
 // The supplied animated ball marks actual contact. Calibrate ankle positions in
 // model metres rather than guessing from the on-screen perspective.
 const contact={};
 for(const [name,t] of [['shoot_instep',.583],['chip',.467]]){
  pose(name,t);
  contact[name]={ankle:bones.foot_R.getWorldPosition(v()),toe:bones.toe_R.getWorldPosition(v())};
 }
 pose('idle_ready',0);
 return {root:wrapper,model,motionRoot:root,bones,clips,pose,mixPose,localAim,contact,shuffle:null}
}
const Y=v(0,1,0),BALL=v(0,.11,11),mix=(a,b,t)=>a+(b-a)*t;
const envelope=(a,peak,b,t)=>t<=peak?smooth(clamp((t-a)/(peak-a),0,1)):smooth(clamp((b-t)/(b-peak),0,1));
function worldAim(b,direction,weight=1){
 if(!b||direction.lengthSq()<1e-10)return;
 b.parent.updateWorldMatrix(true,false);
 const q=b.getWorldQuaternion(new T.Quaternion()),axis=Y.clone().applyQuaternion(q),
   turn=new T.Quaternion().setFromUnitVectors(axis,direction.clone().normalize());
 const local=b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(turn.multiply(q));
 b.quaternion.slerp(local,weight);b.updateWorldMatrix(false,true)
}
function setWorldRotation(b,q,w=1){
 const local=b.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q.clone());
 b.quaternion.slerp(local,w);b.updateWorldMatrix(false,true)
}
// Analytic two-bone IK. The ankle target is kept in world space; the knee bends
// in the natural direction instead of translating a frozen pair of legs.
function legIK(r,side,target,bend,weight=1,ankleRotation=null){
 if(weight<.001)return;
 const hip=r.bones['thigh_'+side],shin=r.bones['shin_'+side],foot=r.bones['foot_'+side];
 const a=hip.getWorldPosition(v()),delta=target.clone().sub(a),length=delta.length();
 if(length<.001)return;
 const scale=r.root.getWorldScale(v()).y,upper=shin.position.length()*scale,lower=foot.position.length()*scale,d=clamp(length,.12,upper+lower-.004),axis=delta.normalize();
 const offset=(upper*upper-lower*lower+d*d)/(2*d),height=Math.sqrt(Math.max(0,upper*upper-offset*offset));
 let normal=bend.clone().addScaledVector(axis,-bend.dot(axis));
 if(normal.lengthSq()<1e-5)normal=v(0,0,1).addScaledVector(axis,-axis.z);
 normal.normalize();
 const knee=a.clone().addScaledVector(axis,offset).addScaledVector(normal,height);
 const ankle=a.clone().addScaledVector(axis,d);
 worldAim(hip,knee.clone().sub(a),weight);
 const actualKnee=shin.getWorldPosition(v());
 worldAim(shin,ankle.sub(actualKnee),weight);
 if(ankleRotation)setWorldRotation(foot,ankleRotation,weight);
}
function orientFoot(foot,dir){
 const old=foot.getWorldQuaternion(new T.Quaternion());
 return new T.Quaternion().setFromUnitVectors(Y.clone().applyQuaternion(old),dir.clone().normalize()).multiply(old)
}
// Captured body motion is played as one continuous clip. The translation of
// the pelvis is part of the motion, so the steps and the player's speed agree.
const motionQ=new T.Quaternion(),motionQ2=new T.Quaternion();
function sampleStriker(r,clip,t){
 const frame=clamp(t*clip.fps,0,clip.frames.length-1),i=Math.floor(frame),u=frame-i,a=clip.frames[i],b=clip.frames[Math.min(i+1,clip.frames.length-1)];
 // Reset unmapped facial/hand/twist bones to our authored presentation pose.
 const root=r.motionRoot;
 root.position.set(mix(a[0],b[0],u),0,mix(a[2],b[2],u));root.quaternion.identity();
 const pelvis=r.bones.pelvis;pelvis.position.set(0,mix(a[1],b[1],u),0);
 for(let k=0;k<motionBones.length;k++){
  const bone=r.bones[motionBones[k]],offset=3+k*4;
  motionQ.fromArray(a,offset).normalize();motionQ2.fromArray(b,offset).normalize();
  bone.quaternion.copy(motionQ).slerp(motionQ2,u);
 }
 r.root.updateMatrixWorld(true);
}
// Anchor the feet to each frame of the source clip before layering body
// movement. As the run begins, those anchors follow the recorded steps.
function addStrikerIdle(r,time,weight){
 if(weight<.0001)return;
 const a=idleMotion(time),b=r.bones;
 const feet=['L','R'].map(side=>{
  const hip=b['thigh_'+side],shin=b['shin_'+side],foot=b['foot_'+side],toe=b['toe_'+side];
  const h=hip.getWorldPosition(v()),k=shin.getWorldPosition(v()),p=foot.getWorldPosition(v()),q=foot.getWorldQuaternion(new T.Quaternion()),axis=p.clone().sub(h).normalize();
  const bend=k.clone().sub(h).addScaledVector(axis,-k.clone().sub(h).dot(axis));
  const anchor=toe.getWorldPosition(v());
  // An occasional heel rock rotates around the planted toe joint. No
  // horizontal foot sliding: its toe remains at the original world point.
  const amount=a['heel'+side]*weight;
  let ankle=p.clone(),rot=q.clone();
  if(amount>.004){
   const toeOffset=toe.position.clone(),delta=new T.Quaternion().setFromAxisAngle(v(1,0,0),amount);
   rot.copy(q).multiply(delta);ankle.copy(anchor).sub(toeOffset.clone().applyQuaternion(rot));
   if(ankle.y<p.y){rot.copy(q).multiply(delta.invert());ankle.copy(anchor).sub(toeOffset.clone().applyQuaternion(rot))}
   if(ankle.y<p.y){rot.copy(q);ankle.copy(p)}
  }
  return {side,ankle,rot,bend:bend.lengthSq()>.00001?bend.normalize():v(0,0,-1)}
 });
 b.pelvis.position.x+=a.shift*weight;
 b.pelvis.position.y+=a.hipY*weight;
 b.pelvis.position.z+=a.hipZ*weight;b.pelvis.rotateY(a.hipTwist*weight);
 b.spine.rotateX(a.spinePitch*weight);b.spine.rotateZ(a.spineRoll*weight);b.spine.rotateY(a.spineYaw*weight);
 b.neck.rotateX(-.018*weight);b.neck.rotateZ(-a.spineRoll*.22*weight);
 b.head.rotateY(a.headYaw*weight);b.head.rotateX(a.headPitch*weight);b.head.rotateZ(a.headRoll*weight);
 for(const side of ['L','R']){
  const s=side==='L'?1:-1;
  b['upperarm_'+side].rotateX(a['arm'+side]*weight);
  b['upperarm_'+side].rotateZ(s*(.034+.032*a.breath.chest)*weight);
  b['forearm_'+side].rotateX(a['elbow'+side]*weight);
  b['hand_'+side].rotateY(a['hand'+side]*weight);
 }
 r.root.updateMatrixWorld(true);
 for(const f of feet)legIK(r,f.side,f.ankle,f.bend,1,f.rot);
 r.root.updateMatrixWorld(true);
}
// Calibrate the boot's striking surface against the actual ball. Preserve
// the captured approach and plant but blend the ankle through a separate
// contact pose for each technique, then back into the captured follow-through.
function refineKick(r,type,run,kick,mode,aimX){
 const contactWeight=mode==='striking'?smooth(clamp((run-.78)/.22,0,1)):['flight','result','ended'].includes(mode)?1-smooth(clamp(kick/.20,0,1)):0;
 if(contactWeight<.001)return;
 const b=r.bones,foot=b.foot_R,hip=b.thigh_R,shin=b.shin_R,ball=BALL.clone(),forward=v(clamp(aimX,-1,1)*.18,0,-1).normalize(),side=v(-forward.z,0,forward.x);
 let axis,offset,point;
 if(type==='finesse'){
  // Open the right hip and strike across the inside of the boot.
  axis=forward.clone().multiplyScalar(.37).addScaledVector(side,.93).add(v(0,-.18,0)).normalize();
  point=ball.clone().addScaledVector(forward,-.091).addScaledVector(side,-.035);point.y=.12;offset=.092;
 }else if(type==='knuckle'){
  // Firm square laces contact through the ball centre, with a locked ankle.
  axis=forward.clone().add(v(0,-.87,0)).normalize();
  point=ball.clone().addScaledVector(forward,-.105);point.y=.116;offset=.078;
 }else if(type==='panenka'){
  // Scoop from beneath the ball with the toe tipped slightly upwards.
  axis=forward.clone().add(v(0,.08,0)).normalize();
  point=ball.clone().addScaledVector(forward,-.041);point.y=.077;offset=.155;
 }else{
  // Laces through the rear of the ball; pointed ankle, not toe-first.
  axis=forward.clone().add(v(0,-.72,0)).normalize();
  point=ball.clone().addScaledVector(forward,-.104);point.y=.106;offset=.085;
 }
 const rot=orientFoot(foot,axis),ankle=point.clone().sub(v(0,offset,0).applyQuaternion(rot));
 const current=foot.getWorldPosition(v()),h=hip.getWorldPosition(v()),k=shin.getWorldPosition(v()),d=current.clone().sub(h).normalize();
 const bend=k.clone().sub(h).addScaledVector(d,-k.clone().sub(h).dot(d));
 // Avoid a teleport: the boot remains within the recorded leg's reach.
 const delta=ankle.clone().sub(current);if(delta.length()>.25)ankle.copy(current).add(delta.setLength(.25));
 legIK(r,'R',ankle,bend.lengthSq()>.00001?bend.normalize():forward,contactWeight,rot);
 const w=contactWeight;
 if(type==='finesse'){b.spine.rotateY(-.085*w);b.spine.rotateZ(.035*w)}
 else if(type==='knuckle'){b.spine.rotateX(.085*w);b.head.rotateX(.07*w)}
 else if(type==='panenka'){b.spine.rotateX(-.075*w);b.head.rotateX(.06*w)}
 else {b.spine.rotateX(.045*w);b.head.rotateX(.035*w)}
 r.root.updateMatrixWorld(true);
}
export function strikerPose(r,{mode,time,run=0,kick=0,outcome,type,aimX=0,power=.75,curve=0,aspect=1,replay=false,opponent=false}){
 const w=r.root,clip=strikerMotions[type]||strikerMotions.driven;
 const yaw=Math.PI+clamp(aimX,-1,1)*(opponent?.28:.15)+(type==='finesse'?curve*.09:0);
 w.rotation.set(0,yaw,0);
 w.position.copy(BALL).sub(v(clip.anchor[0],0,clip.anchor[1]).applyAxisAngle(Y,yaw));w.position.y=0;
 // Restore the non-captured rig transforms (especially after celebration).
 // This also gives the hands softly curved fingers instead of a T-pose.
 r.pose('idle_ready',0);
 const pre=mode==='ready'||mode==='charging';
 const t=pre?0:mode==='striking'?clip.hit*clamp(run,0,1):clip.hit+kick*(type==='panenka'?.83:type==='knuckle'?.86:1);
 sampleStriker(r,clip,t);
 // Preserve the original motion capture at the strike. Blend the idle
 // posture out over the opening 16.5% of the run instead of snapping.
 const idle=replay?0:idleBlend(mode,run);
 if(idle>0)addStrikerIdle(r,time,idle);
 refineKick(r,type,run,kick,mode,aimX);
 // After the captured follow-through completes, react with the upper body
 // while preserving the actual landing position and foot contact.
 if(outcome&&(mode==='result'||mode==='ended')&&kick>.43){
  const w=smooth(clamp((kick-.43)/.36,0,1)),success=outcome==='goal',pump=.08*Math.sin(kick*15);
  if(success){
   for(const side of ['L','R']){let sign=side==='L'?1:-1;r.localAim('upperarm_'+side,v(sign*.76,.42+pump,.10),w*.9);r.localAim('forearm_'+side,v(sign*.12,.94,.22),w*.96)}
   r.bones.head.rotateX(-.12*w);r.bones.spine.rotateX(-.04*w);
  }else{
   for(const side of ['L','R']){let sign=side==='L'?1:-1;r.localAim('upperarm_'+side,v(sign*.55,.23,.20),w*.94);r.localAim('forearm_'+side,v(-sign*.80,.61,.06),w*.96)}
   r.bones.head.rotateX(.23*w);r.bones.spine.rotateX(.08*w);
  }
 }
 // The recorded landing and translation remain untouched.
 w.updateMatrixWorld(true);
}
function newShuffle(r,cx,time,z){
 const scale=r.root.scale.y;return {time,cx,feet:[{side:'L',sign:1,p:v(cx+.21*scale,.095*scale,z+.04),step:null},{side:'R',sign:-1,p:v(cx-.21*scale,.095*scale,z-.04),step:null}]};
}
function shuffleFeet(r,cx,time,z,active){
 let state=r.shuffle;
 if(!state||time<state.time||time-state.time>.25||Math.abs(cx-state.cx)>.45)
  state=r.shuffle=newShuffle(r,cx,time,z);
 const scale=r.root.scale.y,dt=clamp(time-state.time,.001,.15),velocity=(cx-state.cx)/dt;state.cx=cx;state.time=time;
 // Step with the lead foot, then close with the other. A planted foot's target
 // is NOT moved with the keeper's root; only a swinging foot gets a new target.
 for(const f of state.feet){
  if(!f.step)continue;
  const u=clamp((time-f.step.start)/f.step.duration,0,1),e=smooth(u);
  f.p.lerpVectors(f.step.from,f.step.to,e);f.p.y=(.095+.10*Math.sin(Math.PI*u))*scale;
  if(u>=1){f.p.copy(f.step.to);f.step=null}
 }
 if(!state.feet.some(f=>f.step)){
  const direction=Math.sign(velocity)||0,lead=direction>0?'L':'R';
  const candidates=state.feet.map(f=>{
   const desired=cx+f.sign*.21*scale,offset=desired-f.p.x;
   // Never cross the feet: the moving side leads, the trailing foot catches up.
   return {f,offset,rank:Math.abs(offset)+(f.side===lead&&Math.sign(offset)===direction?.035:0)}
  }).sort((a,b)=>b.rank-a.rank);
  const {f,offset}=candidates[0];
  if(Math.abs(offset)>(active?.10:.105)){
   const advance=clamp(velocity*.11,-.13,.13);
   const targetX=cx+f.sign*.21*scale+advance;
   const other=state.feet.find(p=>p!==f);
   const x=f.sign>0?Math.max(targetX,other.p.x+.18):Math.min(targetX,other.p.x-.18);
   f.step={from:f.p.clone(),to:v(x,.095*scale,z+f.sign*.04),start:time,duration:clamp(.27-Math.abs(velocity)*.055,.15,.27)};
  }
 }
 return {feet:state.feet,velocity}
}
// Reach with the wrist and bend the elbow toward a stable pole. This creates
// distinct hand placement for a high stretch, low scoop or central catch.
function armIK(r,side,target,pole,weight=1){
 const shoulder=r.bones['upperarm_'+side],elbow=r.bones['forearm_'+side],hand=r.bones['hand_'+side];
 const origin=shoulder.getWorldPosition(v()),delta=target.clone().sub(origin),len=delta.length();
 if(len<.001)return;
 const scale=r.root.scale.y,a=elbow.position.length()*scale,b=hand.position.length()*scale,d=clamp(len,.075,a+b-.003),n=delta.normalize();
 const l=(a*a-b*b+d*d)/(2*d),h=Math.sqrt(Math.max(0,a*a-l*l));
 let bend=pole.clone().addScaledVector(n,-pole.dot(n));if(bend.lengthSq()<.0001)bend=v(0,0,1).addScaledVector(n,-n.z);bend.normalize();
 const joint=origin.clone().addScaledVector(n,l).addScaledVector(bend,h),end=origin.clone().addScaledVector(n,d);
 worldAim(shoulder,joint.sub(origin),weight);worldAim(elbow,end.sub(elbow.getWorldPosition(v())),weight);
 worldAim(hand,target.clone().sub(hand.getWorldPosition(v())).add(v(0,0,.15)),weight*.55);
}
export function keeperPose(r,{x,ky=.42,f=0,dir=0,age=0,duration=.35,time=0,active=false,kind='',vertical=false,crouch=false,dy=.42,contact=null,impact=0},goal){
 const w=r.root,scale=w.scale.y,cx=x*goal.w*.5,z=.32,q=smooth(clamp(f,0,1)),land=smooth(clamp((age-duration-.07)/.36,0,1)),
 recover=smooth(clamp((age-duration-.27)/.72,0,1)),engaged=(dir||vertical||crouch)&&f>.008&&recover<.995;
 w.position.set(cx,0,z);w.rotation.set(0,0,0);r.pose('idle_ready',((time%2.4)+2.4)%2.4);
 const b=r.bones,pelvis=b.pelvis,baseY=pelvis.position.y,high=dy>.60,low=dy<.34;
 const caught=contact?.kind==='catch';
 if(!engaged){
  const {feet,velocity}=shuffleFeet(r,cx,time,z,active),speed=clamp(velocity,-1.4,1.4),moving=Math.min(1,Math.abs(speed)/.65);
  pelvis.position.y=baseY-.07-(active?.04:0)-.015*moving;pelvis.position.x+=speed*.023;
  b.spine.rotateZ(-speed*.095);b.spine.rotateX(.13+.06*moving);w.updateMatrixWorld(true);
  for(const ft of feet){
   const foot=b['foot_'+ft.side],rotation=foot.getWorldQuaternion(new T.Quaternion());
   legIK(r,ft.side,ft.p,v(ft.sign*.13,0,1),1,rotation);
   const side=ft.sign,armSwing=ft.step?Math.sin(Math.PI*clamp((time-ft.step.start)/ft.step.duration,0,1))*.12:0;
   const show=kind==='showman'?(.5+.5*Math.sin(time*5.8+side*.7)):0;
   r.localAim('upperarm_'+ft.side,v(side*(.49+armSwing+.24*show),-.72+.97*show,.29),.90);
   r.localAim('forearm_'+ft.side,v(side*.38,.10+armSwing+.85*show,.88-.29*show),.94)
  }
  if(caught){
   const chest=b.spine.getWorldPosition(v()),center=chest.add(v(0,.18,.35));
   for(const [side,sign] of [['L',1],['R',-1]])armIK(r,side,center.clone().add(v(sign*.12,0,0)),v(sign,-1,0));
  }
 }else if(!dir){
  r.shuffle=null;
  // Split step, then a two-handed high catch/jump or a low basket scoop.
  const load=Math.sin(Math.PI*clamp(f/.38,0,1)),lift=vertical?Math.sin(Math.PI*clamp(age/(duration+.20),0,1))*.30:0;
  const squash=(crouch?.25:.075)*q*(1-recover)+.08*load;
  pelvis.position.y=baseY-.05-squash;w.position.y=lift*scale;
  b.spine.rotateX(crouch?.32*q*(1-recover):-.05*q);
  w.updateMatrixWorld(true);
  for(const [side,sign] of [['L',1],['R',-1]]){
   const foot=b['foot_'+side],p=v(cx+sign*(crouch?.28:.20)*scale,.095*scale+w.position.y,z+sign*.04);
   legIK(r,side,p,v(sign*.16,0,1),1,foot.getWorldQuaternion(new T.Quaternion()));
   const height=vertical?mix(1.10,2.04*scale,q*(1-land)):mix(1.10,.32*scale,q*(1-recover));
   let target=v(cx+sign*.13,height,z+.31);
   if(caught){const hold=smooth(clamp(impact/.33,0,1)),point=v(contact.x*goal.w/2,clamp(contact.y*goal.h,.22,2.2),.23);target.lerp(point.add(v(sign*.12,0,.06)),(1-hold)*.95);target.lerp(v(cx+sign*.12,1.15*scale,z+.34),hold)}
   armIK(r,side,target,v(sign*.6,-.8,.2),Math.max(q,.3))
  }
 }else{
  r.shuffle=null;
  // Drive off one leg. Low saves sweep near the turf; high dives straighten
  // and reach upward. Then lower the hips, tuck the knee and get back up.
  const takeoff=Math.sin(Math.PI*clamp(f/.38,0,1)),stretch=q*(1-recover);
  const roll=-dir*(low?1.44:high?1.08:1.28)*stretch,landRoll=-dir*1.46*land*(1-recover);
  w.rotation.z=mix(roll,landRoll,land);w.rotation.y=-dir*.12*stretch;
  const pivot=(baseY+.10)*scale;
  const reachCenter=cx-dir*(.53*stretch),height=low?mix(.84,.39,q):high?mix(.89,1.32,q):mix(.88,.83,q);
  const hipHeight=mix(mix(height,.30,land),baseY-.08,recover);
  pelvis.position.y=baseY-.06*takeoff-.07*recover;
  w.position.x=reachCenter+Math.sin(w.rotation.z)*pivot;
  w.position.y=Math.max(.035,hipHeight-Math.cos(w.rotation.z)*pivot+.12*takeoff);
  b.spine.rotateZ(-dir*.09*stretch);w.updateMatrixWorld(true);
  for(const [side,sign] of [['L',1],['R',-1]]){
   const leading=sign===dir,trailing=leading?0:1;
   // The trailing leg folds more deeply, with the leading knee recovering
   // under the torso instead of both legs sliding in a rigid pose.
   r.localAim('thigh_'+side,v(sign*(.12+.15*takeoff),-.95+trailing*.29*stretch,.19*trailing*stretch-.16*takeoff+.27*land),Math.min(1,q*1.65));
   r.localAim('shin_'+side,v(sign*.07,-.96+trailing*.23*stretch,-.40*trailing*stretch+.24*land),Math.min(1,q*1.65));
   let target=leading?v(cx+dir*.18,Math.max(.16,ky*goal.h),z-.025):v(reachCenter+dir*.17,Math.max(.18,hipHeight+.16),z+.36);
   if(contact&&impact<.24&&leading&&contact.kind!=='foot')target.lerp(v(contact.x*goal.w/2,Math.max(.14,contact.y*goal.h),.20),1-smooth(impact/.24));
   if(land>.15&&!leading)target.lerp(v(reachCenter-dir*.30,.16,z+.18),land*(1-recover));
   armIK(r,side,target,v(-dir*.30,-1,.45),Math.min(1,.32+q*.68));
   if(recover>.24){
    const plant=v(cx+sign*.22*scale,.095*scale,z+sign*.05),foot=b['foot_'+side];
    legIK(r,side,plant,v(sign*.13,0,1),recover,orientFoot(foot,v(0,-.28,1)));
   }
  }
 }
 // A close low ball may be blocked with the boot instead of diving hands.
 if(contact?.kind==='foot'&&impact<.42){
  const side=contact.x*goal.w/2>=cx?'L':'R',foot=b['foot_'+side],target=v(contact.x*goal.w/2,.105,z+.19);
  legIK(r,side,target,v(0,0,1),1-smooth(impact/.42),orientFoot(foot,v(0,-.10,1)));
 }
 w.updateMatrixWorld(true)
}
