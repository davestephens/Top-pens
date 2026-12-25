import { World,T,V,GOAL,R } from './world.js?v=21';
import { footballer } from './footballer.js';
import {RippleNet,simulateGoalFinish,sampleGoalFinish} from './goal-net.js?v=15';
import {loadFootballPack,createImportedPlayer,strikerPose,keeperPose} from './imported-assets.js?v=21';
import {shotPath} from './shot-engine.js?v=20';
import {Realism,improvePlayerMaterials} from './realism.js?v=21';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t,smooth=t=>t*t*(3-2*t);
export class PenaltyWorld extends World{
 makePlayer(keeper){return footballer(this.scene,keeper)}
 makePitch(){
  let prev=new Set(this.scene.children);super.makePitch();this.legacyPitch=this.scene.children.filter(o=>!prev.has(o));this.legacyPitch[0].userData.turf=true;for(const o of this.legacyPitch.slice(1,15))o.userData.mowingStripe=true;
 }
 makeGoal(){super.makeGoal();this.legacyGoal=this.net.parent}
 async installPack(progress){
  const pack=await loadFootballPack(progress);
  this.scene.remove(this.kicker.root,this.keeper.root);
  this.kicker=createImportedPlayer(this.scene,pack.athlete,pack.glove,false);
  this.keeper=createImportedPlayer(this.scene,pack.athlete,pack.glove,true);
  improvePlayerMaterials(this.kicker);improvePlayerMaterials(this.keeper);
  this.kicker.root.position.set(-1.2,0,13.2);this.keeper.root.position.set(0,0,.32);
  this.kicker.pose('idle_ready',0);this.keeper.pose('idle_ready',0);
  const goal=pack.goal.scene;this.importedGoal=goal;
  // Keep the imported posts and stanchions; replace the static mesh with
  // a deformable 3D net on both the GPU and software renderers.
  this.legacyGoal.visible=false;
  const oldNet=goal.getObjectByName('Goal_Net');if(oldNet)oldNet.visible=false;
  this.rippleNet=new RippleNet(this.scene,this.renderer);
  goal.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true}});
  this.scene.add(goal);
  this.ball.clear();let model=pack.ball.scene;model.scale.setScalar(R/.11031);
  this.ballMaterials=[];
  model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.material=o.material.clone();const m=o.material;this.ballMaterials.push({mesh:o,m,color:m.color.clone(),emissive:m.emissive?.clone(),intensity:m.emissiveIntensity})}});this.ball.add(model);
  this.fireLight=new T.PointLight(0xff780d,0,3.8,2);this.fireLight.userData.live=true;this.scene.add(this.fireLight);
  this.arena3d=pack.arena.scene;this.arena3d.rotation.y=Math.PI/2;this.arena3d.position.set(0,-.12,52.5);
  this.arena3d.getObjectByName('Goals').visible=false;
  this.arena3d.traverse(o=>{if(o.isMesh){
    const name=o.material?.name||'',palette={
      'Architectural concrete':0x536879,'Blue stadium seat rows':0x294b68,'Dark grey painted steel':0x243c50,'Light grey painted steel':0x688297,
      'Light grey profiled steel cladding':0x4c6174,'White painted steel':0x98b7cb,'White lamp':0xf2f4fb,'Dark bronze anodised aluminium':0x42566a,
      'Grass':0x396b32,'Grass pitch with markings':0x3d7838,'Curtain wall vision glass':0x303e51,'Translucent polycarbonate':0x7c94a6,
      'Perforated aluminium screen':0x677688,'Anodised aluminium':0x506779
    };
    if(palette[name]!==undefined)o.material.userData.softwareColor=palette[name];o.receiveShadow=true
  }});
  this.scene.add(this.arena3d);
  if(this.renderer.isSoftware){
   this.arena3d.getObjectByName('Pitch').visible=false;
   this.arenaGround=new T.Mesh(new T.PlaneGeometry(80,120),new T.MeshStandardMaterial({color:0x397333,roughness:1}));
   this.arenaGround.rotation.x=-Math.PI/2;this.arenaGround.position.set(0,-.043,52.5);this.scene.add(this.arenaGround)
  }
  if(this.renderer.isSoftware){
   this.arenaBackdrop=await new Promise(resolve=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>resolve(null);i.src='art/arena-render.webp'});
  }
  this.realism=new Realism(this);await this.realism.assetsReady;this.setPlace(this.place||'night');this.realism.setQuality(this.graphicsQuality||'medium');this.ready=true;this.camera.far=240;this.camera.updateProjectionMatrix()
 }
 setPlace(place){
  this.place=place;
  if(!this.realism)return;
  this.realism.setVenue(place,this.weather||'clear');
 }
 setGraphics(id){this.graphicsQuality=id;this.realism?.setQuality(id)}
 get coldVenue(){return !!this.realism?.theme.cold}

 makeStadium(){
  // Panoramic stadium artwork is mapped onto the far south stand. The football
  // pitch, post/net, animated athletes, ball and all world-space shadows are 3D.
  this.stadium=new T.Group();this.scene.add(this.stadium);
  const material=new T.MeshBasicMaterial({color:0xffffff});
  const stand=new T.Mesh(new T.PlaneGeometry(38,11.75),material);
  stand.position.set(0,5.875,-12.5);stand.userData.backdrop=true;this.stadium.add(stand);this.forwardStand=stand;
  this.reverseStand=new T.Mesh(new T.PlaneGeometry(52,16.1),material);
  this.reverseStand.position.set(0,8.05,32);this.reverseStand.rotation.y=Math.PI;this.reverseStand.userData.backdrop=true;this.reverseStand.visible=false;this.stadium.add(this.reverseStand);
  this.stadiumReady=new Promise((resolve,reject)=>new T.TextureLoader().load('art/stadium.webp',tex=>{
    tex.colorSpace=T.SRGBColorSpace;tex.repeat.set(1,.545);tex.offset.set(0,.455);
    tex.userData.sourceRect=[0,0,1,.545];this.nightTexture=tex;material.map=tex;material.needsUpdate=true;
    if(this.renderer.isSoftware)this.renderer.lastView=null;resolve()
  },undefined,reject));
 }
 constructor(canvas){
  super(canvas);this.aim.visible=false;this.trail.visible=false;
  this.setVenue(1);this.scene.fog.density=.011;
  this.sun.intensity=2.35;this.fill.intensity=1.5;
  this.renderer.toneMappingExposure=1.12;
  this.kicker.root.userData.live=true;this.keeper.root.userData.live=true;
  this.goalOverlayVisible=true;this.resize();
 }
 resize(){
  super.resize();this.replayView=null;this.scene.userData.replayBackdrop=false;if(this.stadium?.children[0])this.stadium.children[0].scale.x=1;
  const a=this.camera.aspect;
  this.camera.position.set(.08,a<.85?1.72:1.49,a<.85?16.95:18.75);
  this.camera.fov=Math.max(30,2*Math.atan(Math.tan(18.8*Math.PI/180)/a)*180/Math.PI);
  this.camera.fov=Math.min(94,this.camera.fov);
  this.camera.lookAt(0,a<.85?.78:.58,3.6);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld(true);
  if(this.defenseView)this.applyDefenseCamera();
 }
 setDefenseView(active){
  active=!!active;
  if(this.defenseView===active)return;
  this.defenseView=active;this.forwardStand.visible=!active;this.reverseStand.visible=active;
  if(this.importedGoal){const rear=this.importedGoal.getObjectByName('Goal_Stanchions');if(rear)rear.visible=!active}
  if(active)this.applyDefenseCamera();else this.resize();
  if(this.renderer.isSoftware)this.renderer.lastView=null;
 }
 applyDefenseCamera(){
  const a=this.camera.aspect,portrait=a<.85;
  this.camera.position.set(0,portrait?2.75:2.65,portrait?-6.6:-5.1);
  this.camera.fov=Math.min(98,Math.max(37,2*Math.atan(Math.tan((portrait?29:38)*Math.PI/180)/a)*180/Math.PI));
  this.camera.lookAt(0,.68,8.5);this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld(true);
  this.scene.userData.replayBackdrop=true;
  if(this.renderer.isSoftware)this.renderer.lastView=null;
 }
 project(x,y,z){const p=V(x,y,z).project(this.camera);return [(p.x*.5+.5)*this.canvas.clientWidth,(-p.y*.5+.5)*this.canvas.clientHeight]}
 goalPoint(x,y){return this.project(x*GOAL.w*.5,y*GOAL.h,0)}
 fromScreen(x,y){
  const rect=this.canvas.getBoundingClientRect(),p=V(x/rect.width*2-1,-y/rect.height*2+1,.5).unproject(this.camera),dir=p.sub(this.camera.position).normalize();
  const q=-this.camera.position.z/dir.z;let hit=this.camera.position.clone().addScaledVector(dir,q);return{x:hit.x/(GOAL.w*.5),y:hit.y/GOAL.h}
 }
 resetActor(r){
  r.root.rotation.set(0,0,0);r.root.position.set(0,0,0);r.pelvis.position.set(0,1.015,0);r.body.rotation.set(0,0,0);
  for(let a of r.arms){a.shoulder.rotation.set(0,0,a.side*.15);a.elbow.rotation.set(-.18,0,0);a.hand.rotation.set(0,0,0)}
  for(let l of r.legs){l.hip.rotation.set(0,0,l.side*.055);l.knee.rotation.set(0,0,0);l.foot.rotation.set(0,0,0)}
 }
 actorStriker({mode,time,elapsed=0,run=0,kick=0,outcome,type,aimX,power,curve,replay=false,opponent=false}){
  if(this.ready)strikerPose(this.kicker,{mode,time,elapsed,run,kick,outcome,type,aimX,power,curve,aspect:this.camera.aspect,replay,opponent});
 }
 strikerBreathAnchor(){
  const h=this.kicker?.bones?.head;if(!this.ready||!h)return null;
  h.updateWorldMatrix(true,false);
  const mouth=h.localToWorld(V(0,.046,.131)),head=h.localToWorld(V(0,.122,0));
  const forward=V(0,-.04,1).applyQuaternion(h.getWorldQuaternion(new T.Quaternion())).normalize();
  return {mouth,head,forward}
 }
 setKeeperProfile(profile,kind){
  if(!this.ready||this.keeperKind===kind)return;
  this.keeperKind=kind;this.keeper.root.scale.setScalar(profile.scale);this.keeper.shuffle=null;
  const palette={Shirt:profile.shirt,Shirt_Panel:profile.trim,Shirt_Trim:profile.shirt,Socks:profile.shirt,Sock_Band:profile.trim,Shorts_Trim:profile.shirt,Boot_Accent:profile.shirt};
  this.keeper.root.traverse(o=>{const m=o.material;if(m?.color){const name=m.name.replace(/_\d+$/,'');if(palette[name]!==undefined){m.color.setHex(palette[name]);delete m.userData.softwareColor;delete o.userData.faceColors}}});
 }
 setStrikerTeam(opponent){
  if(!this.ready||this.opponentKit===opponent)return;this.opponentKit=opponent;
  const kit=opponent?{Shirt:0xd63b45,Shirt_Panel:0x941d35,Shirt_Trim:0xffd8d2,Shorts:0x302233,Shorts_Trim:0xe13d55,Socks:0xd63b45,Sock_Band:0xffd8d2,Boot_Accent:0xba3c39}:{Shirt:0x1486ba,Shirt_Panel:0x0e527c,Shirt_Trim:0xdaf6fa,Shorts:0x172d4b,Shorts_Trim:0x1a87b0,Socks:0x1686b4,Sock_Band:0xc8e5f3,Boot_Accent:0x1d6a93};
  this.kicker.root.traverse(o=>{const m=o.material;if(m?.color){const key=m.name.replace(/_\d+$/,'');if(kit[key]!==undefined){m.color.setHex(kit[key]);delete m.userData.softwareColor;delete o.userData.faceColors}}});
 }
 setWeather(weather){
  if(this.weather===weather)return;this.weather=weather;this.updateWeather();
 }
 updateWeather(){this.realism?.setVenue(this.place||'night',this.weather||'clear')}
 setFireball(active){
  const level=Number(active)||0;
  if(this.hotBall===level||!this.ballMaterials)return;this.hotBall=level;
  const colors=[null,[0xffb841,0x8d2c11,0xf94308],[0xa7eaff,0x184ba5,0x4daeff],[0xffe7ba,0x9137a8,0xff64da]];
  for(let {mesh,m,color,emissive,intensity} of this.ballMaterials){if(level){const pal=colors[level];m.color.setHex(color.r+color.g+color.b>1.1?pal[0]:pal[1]);if(m.emissive){m.emissive.setHex(pal[2]);m.emissiveIntensity=.32+level*.17}}else{m.color.copy(color);if(emissive){m.emissive.copy(emissive);m.emissiveIntensity=intensity}}delete mesh.userData.faceColors}
  if(this.fireLight){this.fireLight.intensity=level?8+level*3:0;if(level)this.fireLight.color.setHex(colors[level][2])}
 }
 actorKeeper(options){if(this.ready)keeperPose(this.keeper,options,GOAL)}
 ballPoint(a,u){
  return V(...shotPath(a,u,GOAL.w,GOAL.h,R))
 }
 beginGoalFinish(shot){
  const at=this.ballPoint(shot,1),before=this.ballPoint(shot,.985);
  // Preserve the actual incoming shot direction, including the curve and
  // steep descent of a chip, as it travels behind the goal line.
  const velocity=at.clone().sub(before).multiplyScalar(1/(shot.travel*.015));
  return simulateGoalFinish(at.toArray(),velocity.toArray(),{hot:shot.hot});
 }
 render(ball){
  this.rippleNet?.update(ball.finish,ball.netTime||0,ball.pressing||[]);
  if(this.rippleNet){
   const net=this.rippleNet,rest=!this.defenseView&&!net.active,flex=!this.defenseView&&net.active;
   if(net.rest.object.visible!==rest||net.flex.object.visible!==flex){net.rest.object.visible=rest;net.flex.object.visible=flex;if(this.renderer.isSoftware)this.renderer.lastView=null}
  }
  if(this.hotBall&&this.fireLight)this.fireLight.position.copy(ball.p);
  this.realism?.update(performance.now()/1000,!!ball.finish||this.hotBall>0);
  super.render(ball);
 }
 ballState(shot,mode){
  if(!shot||mode==='charging'||mode==='ready'||mode==='striking')return {p:V(0,R,11),spinAngleX:0,spinAngleY:0,spinAngleZ:0};
  let u=clamp(shot.t/shot.travel,0,1),p=this.ballPoint(shot,u),a=shot.impact||0;
  if(mode==='result'||mode==='ended'){
   if(shot.outcome==='goal'&&shot.finish){
    const s=sampleGoalFinish(shot.finish,a);p.fromArray(s.p);
    const roll=Math.min(a,.18)*13+Math.max(0,a-.18)*2.5;
    return {p,spinAngleX:shot.t*(shot.knuckle?.32:15)+roll,spinAngleY:shot.spin*shot.t+Math.min(a,.3)*shot.spin*.42,spinAngleZ:shot.spin*shot.t*.5,finish:shot.finish,netTime:a,pressing:s.pressing};
   }
   else if(shot.outcome==='save'&&shot.save){
    const save=shot.save;p.z=.18;
    if(save.kind==='catch'&&this.keeper?.bones){
     const b=this.keeper.bones,held=b.hand_L.getWorldPosition(V()).add(b.hand_R.getWorldPosition(V())).multiplyScalar(.5);
     held.z+=.10;held.y=Math.max(R,held.y);
     p.lerp(held,smooth(clamp(a/.15,0,1)));
     return {p,spinAngleX:shot.t*(shot.knuckle?.32:15),spinAngleY:shot.spin*shot.t,spinAngleZ:0};
    }
    const t=Math.min(a,1.2),tip=save.kind==='tip',foot=save.kind==='foot';
    p.x+=save.side*t*(tip?2.8:foot?1.5:3.5);p.z+=t*(tip?3.2:foot?6.0:4.7);
    p.y=Math.max(R,p.y+(tip?2.3:foot?.75:1.55)*t-4.9*t*t);
   }
   else if(shot.outcome==='wood'){p.z=Math.min(7,a*6.3);p.x+=Math.sign(shot.x||1)*a*1.45;p.y=Math.max(R,p.y-a*a*3.8)}
   else if(shot.outcome==='short'){p.z=Math.max(.7,p.z-a*2)}
   else {p.z=-Math.min(6,a*5.8);p.y=Math.max(R,p.y-a*a*1.1);p.x+=shot.x*a*.86}
  }
  return {p,spinAngleX:shot.t*(shot.knuckle?.32:15)+a*8,spinAngleY:shot.spin*shot.t,spinAngleZ:shot.spin*shot.t*.5}
 }
}
