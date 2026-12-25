import * as T from './vendor/three.module.js';
import {SoftwareRenderer} from './software.js?v=21';
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export const GOAL={w:7.32,h:2.44,z:0,depth:1.65,post:.06}, R=.115;
const c=(hex)=>new T.Color(hex),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const materials=new Map();
function mat(color,roughness=.68,metalness=0){const k=[color,roughness,metalness].join(':');if(!materials.has(k))materials.set(k,new T.MeshStandardMaterial({color,roughness,metalness}));return materials.get(k)}
const sphere=new T.SphereGeometry(1,16,12),boxGeo=new T.BoxGeometry(1,1,1),cylinder=new T.CylinderGeometry(1,1,1,12),caps=new T.CapsuleGeometry(1,1,5,12);
function mesh(geo,material,parent,x=0,y=0,z=0,sx=1,sy=1,sz=1,shadow=false){const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.castShadow=shadow;m.receiveShadow=shadow;parent.add(m);return m}
function box(parent,x,y,z,sx,sy,sz,material,shadow=false){return mesh(boxGeo,material,parent,x,y,z,sx,sy,sz,shadow)}
function ell(parent,x,y,z,sx,sy,sz,material,shadow=true){return mesh(sphere,material,parent,x,y,z,sx,sy,sz,shadow)}
function bar(parent,p,q,r,material,shadow=false){let o=mesh(cylinder,material,parent,0,0,0,r,p.distanceTo(q),r,shadow);o.position.copy(p).add(q).multiplyScalar(.5);o.quaternion.setFromUnitVectors(V(0,1,0),q.clone().sub(p).normalize());return o}
function group(parent,x=0,y=0,z=0){let g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
function texCanvas(w,h,draw){let can=document.createElement('canvas');can.width=w;can.height=h;draw(can.getContext('2d'),w,h);let tex=new T.CanvasTexture(can);tex.colorSpace=T.SRGBColorSpace;return tex}
function rng(seed){let a=seed;return()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296}}
function grassTex(){
 let random=rng(244), t=texCanvas(512,512,(ctx,w,h)=>{ctx.fillStyle='#528a3b';ctx.fillRect(0,0,w,h);let im=ctx.getImageData(0,0,w,h);for(let i=0;i<im.data.length;i+=4){let n=(random()-.5)*35;im.data[i]+=n*.8;im.data[i+1]+=n;im.data[i+2]+=n*.6}ctx.putImageData(im,0,0);for(let i=0;i<20000;i++){let x=random()*w,y=random()*h;ctx.strokeStyle=random()>.5?'#b5d37c44':'#173a2150';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(random()-.5)*2,y-random()*3-1);ctx.stroke()}});
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(16,18);t.anisotropy=4;return t
}
function shadowTexture(){return texCanvas(64,64,(ct,w,h)=>{let g=ct.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);g.addColorStop(0,'rgba(0,0,0,.55)');g.addColorStop(.6,'rgba(0,0,0,.25)');g.addColorStop(1,'rgba(0,0,0,0)');ct.fillStyle=g;ct.fillRect(0,0,w,h)})}
function numberTexture(n){return texCanvas(128,128,(ctx,w,h)=>{ctx.fillStyle='rgba(0,0,0,0)';ctx.clearRect(0,0,w,h);ctx.fillStyle='#eaf7f8';ctx.font='bold 95px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(n,w/2,h/2+3)})}
export class World{
 constructor(canvas){
  this.canvas=canvas;this.scene=new T.Scene();this.scene.background=c(0x14273c);this.scene.fog=new T.FogExp2(0x14273c,.017);
  let gl=null;try{gl=canvas.getContext('webgl2',{antialias:true,powerPreference:'high-performance',alpha:false})}catch(e){};this.renderer=gl?new T.WebGLRenderer({canvas,context:gl,antialias:true,powerPreference:'high-performance'}):new SoftwareRenderer(canvas);this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFShadowMap;this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.24;
  this.camera=new T.PerspectiveCamera(43,1,.06,150);this.camera.position.set(.1,1.85,16.7);this.look=V(0,.25,4.5);this.camera.lookAt(this.look);
  this.scene.add(new T.HemisphereLight(0xd2e9ff,0x364425,2.1));this.sun=new T.DirectionalLight(0xfff3d0,3.1);this.sun.position.set(-7,15,7);this.sun.castShadow=true;this.sun.shadow.mapSize.set(1024,1024);Object.assign(this.sun.shadow.camera,{left:-10,right:10,top:12,bottom:-11,near:1,far:35});this.sun.shadow.bias=-.0007;this.sun.shadow.normalBias=.025;this.sun.target.position.set(0,0,5);this.scene.add(this.sun,this.sun.target);this.fill=new T.DirectionalLight(0x97c8ff,1.2);this.fill.position.set(10,6,-8);this.scene.add(this.fill);
  this.standMat=mat(0x273b4d);this.trimMat=mat(0x264f65);this.adMat=new T.MeshStandardMaterial({color:0x1c4b67,emissive:0x1c4b67,emissiveIntensity:.45,roughness:.8});
  this.makePitch();this.makeStadium();this.makeGoal();this.ball=this.makeBall();this.kicker=this.makePlayer(false);this.keeper=this.makePlayer(true);this.aim=this.makeAim();this.shadowMap=shadowTexture();this.ballShadow=this.blob(.34,.34);this.keeperShadow=this.blob(.72,.42);this.kickerShadow=this.blob(.64,.38);this.trail=this.makeTrail();for(let o of [this.ball,this.kicker.root,this.keeper.root,this.aim,this.ballShadow,this.keeperShadow,this.kickerShadow,this.trail])o.userData.live=true;
  this.resize();this.setVenue(0)
 }
 resize(){let w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);this.camera.aspect=w/h;let horizontal=42*Math.PI/180;this.camera.fov=Math.max(36,Math.min(97,2*Math.atan(Math.tan(horizontal/2)/this.camera.aspect)*180/Math.PI));this.camera.updateProjectionMatrix()}
 makePitch(){
  const g=grassTex(),ground=new T.Mesh(new T.PlaneGeometry(48,47),new T.MeshStandardMaterial({map:g,color:0xb1d8a0,roughness:.93}));ground.rotation.x=-Math.PI/2;ground.position.set(0,-.015,6);ground.receiveShadow=true;this.scene.add(ground);
  let shades=[new T.MeshStandardMaterial({color:0x75a345,transparent:true,opacity:.18,depthWrite:false}),new T.MeshStandardMaterial({color:0x24572b,transparent:true,opacity:.18,depthWrite:false})];for(let j=0;j<14;j++){let m=mesh(new T.PlaneGeometry(48,3.3),shades[j%2],this.scene,0,-.002,-15+j*3.3);m.rotation.x=-Math.PI/2;m.receiveShadow=true}
  let white=mat(0xd2e1cf,.82);const paint=(a,b,w=.08)=>{let len=a.distanceTo(b),m=box(this.scene,(a.x+b.x)/2,.005,(a.z+b.z)/2,w,.01,len,white);m.rotation.y=Math.atan2(b.x-a.x,b.z-a.z);m.receiveShadow=true};
  paint(V(-22,0,0),V(22,0,0));paint(V(-20.15,0,0),V(-20.15,0,16.5));paint(V(20.15,0,0),V(20.15,0,16.5));paint(V(-20.15,0,16.5),V(20.15,0,16.5));
  paint(V(-9.16,0,0),V(-9.16,0,5.5));paint(V(9.16,0,0),V(9.16,0,5.5));paint(V(-9.16,0,5.5),V(9.16,0,5.5));
  let mark=mesh(new T.CircleGeometry(.105,24),white,this.scene,0,.008,11);mark.rotation.x=-Math.PI/2;
  // The D arc at the edge of the penalty box.
  let prev=null;for(let k=0;k<=35;k++){let ang=-.925+k/35*1.85,cur=V(Math.sin(ang)*9.15,0,11+Math.cos(ang)*9.15);if(cur.z>=16.48&&prev)paint(prev,cur,.07);prev=cur}
 }
 makeStadium(){
  let random=rng(17),dark=mat(0x182b38),concrete=mat(0x526271,.84),rail=mat(0x8aa0a8,.55,.15),roof=mat(0x2a4255,.75),roofMetal=mat(0x6d8792,.5,.33),seat=mat(0x455d75),lamp=new T.MeshStandardMaterial({color:0xffffff,emissive:0xceedff,emissiveIntensity:5,roughness:.4});
  this.stadium=group(this.scene);const bodies=[],heads=[],dummy=new T.Object3D(),palette=[0xe1e1d1,0x233e6a,0x517d96,0xd67c56,0x326174,0xa84b60,0xd1b1b1,0x122d41,0x6d8993,0x678e57];
  const stand=(root,width,rows,depth)=>{ 
   box(root,0,.65,0,width,1.3,.58,dark);
   for(let i=0;i<rows;i++){let y=.55+i*.55,z=-1.1-i*.79;box(root,0,y-.13,z,width,.31,.83,this.standMat);box(root,0,y+.24,z-.35,width,.42,.16,seat);if(i%3===0)box(root,0,y+.14,z+.42,width,.08,.09,rail);
    for(let x=-width/2+.45;x<width/2-.2;x+=.53){if(random()<.10||Math.abs(x%8)<.25)continue;let hh=.46+random()*.13;let px=x+(random()-.5)*.16,py=y+hh*.45,pz=z+.06;let color=palette[Math.floor(random()*palette.length)];root.updateMatrixWorld(true);let p=root.localToWorld(V(px,py,pz)),h=root.localToWorld(V(px,y+hh*.96,pz+.02));bodies.push([p,hh,color]);heads.push([h,[0x916b4e,0xb98a68,0x6d4b37,0xd0ab90,0xa77c5b][Math.floor(random()*5)]])}
   }
   let top=.65+rows*.55;box(root,0,top-.5,-rows*.79-1,width,1.1,.6,concrete);box(root,0,top+.32,-rows*.79-1.2,width,.22,2.5,roof);
   for(let x=-width/2+.5;x<=width/2;x+=5.5){bar(root,V(x,top,-rows*.79-.6),V(x,top+2.3,-rows*.79-.6),.075,roofMetal);bar(root,V(x,top+2.2,-rows*.79-.6),V(x,top+1.6,-rows*.79+2),.075,roofMetal)}
   box(root,0,top+2.2,-rows*.79-.6,width,.11,.11,roofMetal);box(root,0,top+1.58,-rows*.79+2,width,.13,.09,roofMetal);
   for(let x=-width/2+2.5;x<width/2;x+=7){box(root,x,top+1.42,-rows*.79+1.9,2.5,.22,.15,roofMetal);for(let k=0;k<6;k++)box(root,x-1.04+k*.42,top+1.42,-rows*.79+2.02,.30,.15,.07,lamp)}
   // Advertising boards at the front of each stand.
   for(let x=-width/2+1.6;x<width/2-1;x+=3.2){box(root,x,.48,.57,3.03,.86,.15,dark);box(root,x,.5,.66,2.96,.70,.04,this.adMat)}
  };
  const behind=group(this.stadium,0,0,-7.1);stand(behind,43,10,10);
  const left=group(this.stadium,-24,0,9);left.rotation.y=Math.PI/2;stand(left,40,9,10);
  const right=group(this.stadium,24,0,9);right.rotation.y=-Math.PI/2;stand(right,40,9,10);
  const front=group(this.stadium,0,0,29);front.rotation.y=Math.PI;stand(front,43,7,9);
  let crowdBody=new T.InstancedMesh(boxGeo,mat(0xffffff,.94),bodies.length);let crowdHead=new T.InstancedMesh(new T.SphereGeometry(1,6,4),mat(0xffffff,.85),heads.length);
  bodies.forEach(([p,h,col],i)=>{dummy.position.copy(p);dummy.scale.set(.27,h,.22);dummy.rotation.set(0,random()*.35,0);dummy.updateMatrix();crowdBody.setMatrixAt(i,dummy.matrix);crowdBody.setColorAt(i,c(col))});heads.forEach(([p,col],i)=>{dummy.position.copy(p);dummy.scale.set(.105,.12,.11);dummy.rotation.set(0,0,0);dummy.updateMatrix();crowdHead.setMatrixAt(i,dummy.matrix);crowdHead.setColorAt(i,c(col))});crowdBody.instanceMatrix.needsUpdate=true;crowdHead.instanceMatrix.needsUpdate=true;this.stadium.add(crowdBody,crowdHead);
  // Four floodlight towers make the distant horizon distinct.
  for(let x of [-21,21]){for(let z of [-14,24]){bar(this.stadium,V(x,0,z),V(x,11,z),.13,roofMetal);box(this.stadium,x,11.4,z,3.6,1.24,.32,dark);for(let row=0;row<3;row++)for(let n=0;n<9;n++)box(this.stadium,x-1.5+n*.375,11.04+row*.36,z+.2,.29,.24,.08,lamp)}}
 }
 makeGoal(){
  const goal=group(this.scene),white=mat(0xf3f7f0,.36,.1),w=GOAL.w/2,h=GOAL.h,d=GOAL.depth;
  bar(goal,V(-w,0,0),V(-w,h,0),.06,white,true);bar(goal,V(w,0,0),V(w,h,0),.06,white,true);bar(goal,V(-w,h,0),V(w,h,0),.06,white,true);for(let x of [-w,w]){bar(goal,V(x,.035,0),V(x,.035,-d),.035,white);bar(goal,V(x,.035,-d),V(x,h-.26,-d),.025,white);bar(goal,V(x,h,0),V(x,h-.26,-d),.028,white)}bar(goal,V(-w,h-.26,-d),V(w,h-.26,-d),.025,white);
  this.net=group(goal);let points=[];const seg=(a,b)=>points.push(...a,...b);
  for(let i=0;i<=61;i++){let x=mix(-w,w,i/61);seg([x,0,-d],[x,h-.26,-d]);seg([x,h,0],[x,h-.26,-d])}
  for(let i=0;i<=20;i++){let yy=i/20*(h-.26);seg([-w,yy,-d],[w,yy,-d]);for(let x of [-w,w])seg([x,yy+(yy/(h-.26))*.26,0],[x,yy,-d])}
  for(let i=0;i<=14;i++){let z=-d*i/14,y=mix(h,h-.26,i/14);seg([-w,y,z],[w,y,z]);for(let x of [-w,w])seg([x,0,z],[x,y,z])}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));this.net.add(new T.LineSegments(geo,new T.LineBasicMaterial({color:0xe0eada,transparent:true,opacity:.74})))
 }
 makeBall(){
  let g=group(this.scene);const white=mat(0xf5f6ef,.35),black=mat(0x151d25,.48);
  mesh(new T.SphereGeometry(R,28,18),white,g,0,0,0,1,1,1,true);
  // Twelve pentagonal panels wrap around a real sphere.
  let centers=[];const phi=(1+Math.sqrt(5))/2;for(const a of [-1,1])for(const b of [-1,1])centers.push(V(0,a,b*phi),V(a,b*phi,0),V(a*phi,0,b));
  const pos=[];for(let n of centers){n.normalize();let tangent=V(0,1,0).cross(n);if(tangent.lengthSq()<.05)tangent=V(1,0,0).cross(n);tangent.normalize();let bit=n.clone().cross(tangent).normalize();let v=[];for(let j=0;j<5;j++){let a=Math.PI*2*j/5;v.push(n.clone().addScaledVector(tangent,Math.cos(a)*.36).addScaledVector(bit,Math.sin(a)*.36).normalize().multiplyScalar(R+.0065))}for(let j=0;j<5;j++)pos.push(...n.clone().multiplyScalar(R+.0067).toArray(),...v[j].toArray(),...v[(j+1)%5].toArray())}
  let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.computeVertexNormals();let pm=black.clone();pm.side=T.DoubleSide;g.add(new T.Mesh(geo,pm));return g
 }
 makePlayer(keeper){
  let root=group(this.scene),pelvis=group(root,0,.96,0),body=group(pelvis);
  const kit=new T.MeshStandardMaterial({color:keeper?0xff9534:0x1589b4,roughness:.62}),trim=mat(0xecf4ef,.65),shorts=mat(0x172c3a),skin=mat(keeper?0xaa744d:0xc59066,.72),hair=mat(keeper?0x292622:0x302320),boot=mat(0x141c22,.53),sole=mat(0x9cb3b1,.7),glove=mat(0xe8f1ef,.64),gloveTrim=mat(0xa5d94a);
  ell(body,0,.19,0,.225,.28,.13,kit);
  ell(body,0,.36,0,.258,.17,.145,kit);ell(body,0,.03,0,.2,.11,.125,shorts);box(body,0,.12,.128,.32,.025,.008,trim);
  ell(body,0,.5,0,.064,.09,.066,skin);ell(body,0,.64,.005,.107,.133,.105,skin);ell(body,0,.716,-.006,.111,.075,.109,hair);
  ell(body,0,.64,.108,.022,.028,.025,skin);ell(body,-.045,.666,.095,.012,.01,.012,hair);ell(body,.045,.666,.095,.012,.01,.012,hair);
  // Shirt number follows the articulated torso.
  let number=new T.Mesh(new T.PlaneGeometry(.19,.19),new T.MeshBasicMaterial({map:numberTexture(keeper?'1':'9'),transparent:true,depthWrite:false}));number.position.set(0,.28,-.141);number.rotation.y=Math.PI;body.add(number);
  let chest=group(body,0,.32,0),head=group(body,0,.65,0),arms=[],legs=[],colliders=[{node:chest,r:.235},{node:head,r:.115}];
  for(let side of [-1,1]){
   let shoulder=group(body,side*.235,.435,0);ell(shoulder,0,-.07,0,.08,.105,.078,kit);ell(shoulder,0,-.15,0,.064,.13,.061,keeper?kit:skin);
   let elbow=group(shoulder,0,-.25,0);ell(elbow,0,-.07,0,.062,.105,.059,keeper?kit:skin);ell(elbow,0,-.17,0,.047,.055,.047,skin);
   let hand=group(elbow,0,-.225,0);ell(hand,0,0,.008,keeper?.087:.048,keeper?.105:.075,keeper?.062:.038,keeper?glove:skin);if(keeper)ell(hand,0,.017,.056,.063,.068,.016,gloveTrim);
   arms.push({side,shoulder,elbow,hand});colliders.push({node:hand,r:keeper?.14:.08},{node:elbow,r:.088});
   let hip=group(pelvis,side*.115,-.065,0);ell(hip,0,-.11,0,.117,.153,.107,shorts);ell(hip,0,-.254,0,.083,.148,.079,skin);
   let knee=group(hip,0,-.413,0);ell(knee,0,-.15,0,.072,.178,.068,kit);ell(knee,0,-.05,0,.075,.025,.076,trim);
   let foot=group(knee,0,-.33,.025);ell(foot,0,-.024,.062,.076,.052,.137,boot);ell(foot,0,-.058,.062,.079,.012,.136,sole);
   legs.push({side,hip,knee,foot});colliders.push({node:knee,r:.1},{node:foot,r:.09})
  }
  const rig={root,pelvis,body,arms,legs,colliders,kit,parts:[root,pelvis,body,...arms.flatMap(a=>[a.shoulder,a.elbow]),...legs.flatMap(l=>[l.hip,l.knee])]};
  return rig
 }
 makeAim(){
  let g=group(this.scene),ring=new T.Mesh(new T.RingGeometry(.135,.165,36),new T.MeshBasicMaterial({color:0xe4ff5f,side:T.DoubleSide,transparent:true,opacity:.95,depthTest:false}));g.add(ring);
  for(let i=0;i<4;i++){let a=i*Math.PI/2,geom=new T.BoxGeometry(.025,.10,.012),m=new T.Mesh(geom,new T.MeshBasicMaterial({color:0xe4ff5f,depthTest:false}));m.position.set(Math.sin(a)*.21,Math.cos(a)*.21,0);m.rotation.z=-a;g.add(m)}g.renderOrder=9;g.position.z=.22;return g
 }
 blob(x,z){const m=new T.Mesh(new T.PlaneGeometry(x*2,z*2),new T.MeshBasicMaterial({map:this.shadowMap,transparent:true,depthWrite:false,opacity:.65}));m.rotation.x=-Math.PI/2;m.position.y=.02;this.scene.add(m);return m}
 makeTrail(){let geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(new Float32Array(3*16),3));geo.setDrawRange(0,0);let m=new T.Line(geo,new T.LineBasicMaterial({color:0xe7f5d6,transparent:true,opacity:.36}));m.frustumCulled=false;this.scene.add(m);return m}
 setTrail(pts){const a=this.trail.geometry.attributes.position;for(let i=0;i<Math.min(pts.length,16);i++)a.setXYZ(i,...pts[i].toArray());a.needsUpdate=true;this.trail.geometry.setDrawRange(0,Math.min(pts.length,16))}
 setVenue(i){const themes=[{name:'HARBOUR GROUND',sky:0x597e9b,stand:0x263e58,trim:0x317c93,ad:0x216e88,sun:0xffeed7,power:3.2,fill:1.2},{name:'FLOODLIGHT ARENA',sky:0x0c1934,stand:0x283347,trim:0x32459b,ad:0x4c54b0,sun:0xddeeff,power:3.05,fill:1.7},{name:'CROWN STADIUM',sky:0x452d56,stand:0x55405c,trim:0x955050,ad:0x81415c,sun:0xffc794,power:3.4,fill:1.25}];let t=themes[i]||themes[0];this.scene.background.setHex(t.sky);this.scene.fog.color.setHex(t.sky);this.standMat.color.setHex(t.stand);this.trimMat.color.setHex(t.trim);this.adMat.color.setHex(t.ad);this.adMat.emissive.setHex(t.ad);this.sun.color.setHex(t.sun);this.sun.intensity=t.power;this.fill.intensity=t.fill;return t.name}
 setKits(defend){this.kicker.kit.color.setHex(defend?0xd94c55:0x1889c1);this.keeper.kit.color.setHex(defend?0x37ce98:0xff9132)}
 resetPose(r){r.root.rotation.set(0,0,0);r.pelvis.position.set(0,.96,0);r.body.rotation.set(0,0,0);for(let a of r.arms){a.shoulder.rotation.set(0,0,a.side*.1);a.elbow.rotation.set(-.13,0,0)}for(let l of r.legs){l.hip.rotation.set(0,0,0);l.knee.rotation.set(0,0,0)}}
 poseKicker(state,t,run=0){
  let r=this.kicker;this.resetPose(r);r.root.rotation.y=Math.PI;r.root.position.set(-1.12,0,12.65);
  if(state==='idle'){r.pelvis.position.y=.925+Math.sin(t*4)*.009;r.legs[0].hip.rotation.x=-.15;r.arms[0].shoulder.rotation.x=.2;r.arms[1].shoulder.rotation.x=-.2}
  else if(state==='run'){
   let q=clamp(run,0,1);r.root.position.set(mix(-1.12,-.37,q),0,mix(12.65,11.05,q));r.pelvis.position.y=.93+Math.sin(q*Math.PI*4)*.055;r.body.rotation.x=.15;
   for(let i=0;i<2;i++){let wave=Math.sin(q*12+i*Math.PI);r.legs[i].hip.rotation.x=wave*.55;r.legs[i].knee.rotation.x=Math.max(0,-wave)*.7;r.arms[i].shoulder.rotation.x=-wave*.43;r.arms[i].elbow.rotation.x=-.65}
   if(q>.69){let k=(q-.69)/.31;r.legs[1].hip.rotation.x=mix(.62,-1.12,k);r.legs[1].knee.rotation.x=mix(.76,.08,k);r.legs[0].hip.rotation.x=-.08;r.legs[0].knee.rotation.x=.13;r.arms[1].shoulder.rotation.z=.76;r.arms[0].shoulder.rotation.z=-.55}
  }else{let q=clamp(run,0,1);r.root.position.set(-.34,0,10.98-.3*q);r.body.rotation.x=.13;r.legs[1].hip.rotation.x=mix(-1.12,-.1,q);r.legs[1].knee.rotation.x=.1;r.legs[0].hip.rotation.x=.04;r.arms[0].shoulder.rotation.z=-.48*(1-q);r.arms[1].shoulder.rotation.z=.64*(1-q)}
  r.root.updateMatrixWorld(true)
 }
 poseKeeper(t,dive){
  let r=this.keeper;this.resetPose(r);r.root.position.set(Math.sin(t*2.4)*.10,0,.33);r.pelvis.position.y=.86;
  for(let a of r.arms){a.shoulder.rotation.z=a.side*.64;a.shoulder.rotation.x=-.18;a.elbow.rotation.x=-.45}for(let l of r.legs){l.hip.rotation.z=l.side*.22;l.hip.rotation.x=-.29;l.knee.rotation.x=.57}r.body.rotation.x=.10;
  if(dive&&t>=dive.start){
   let u=clamp((t-dive.start)/dive.duration,0,1),e=1-Math.pow(1-u,2.2),x=dive.x,y=dive.y,side=Math.sign(x)||1,span=Math.abs(x);
   if(span<.6){r.root.position.x=mix(dive.from||0,x,e);r.root.position.y=Math.max(0,(y-1.6)) * Math.sin(e*Math.PI*.65);r.pelvis.position.y=mix(.86,.94,e);
    for(let a of r.arms){a.shoulder.rotation.z=a.side*mix(.64,2.7,e);a.elbow.rotation.x=-.05}
   }else{
    let roll=mix(0,side*-1.38,e),extension=span<1.6?span*.7:1.42;
    r.root.position.x=mix(dive.from||0,x-side*extension,e);r.root.position.y=mix(0,Math.max(.08,y-.49),e)+Math.sin(u*Math.PI)*.12;
    r.root.rotation.z=roll;r.pelvis.position.y=mix(.86,.94,e);r.body.rotation.x=mix(.10,0,e);
    for(let a of r.arms){a.shoulder.rotation.z=a.side*mix(.64,2.82,e);a.shoulder.rotation.x=mix(-.18,-.04,e);a.elbow.rotation.x=mix(-.45,-.10,e)}
    for(let l of r.legs){l.hip.rotation.z=l.side*mix(.22,.09,e);l.hip.rotation.x=mix(-.29,.13,e);l.knee.rotation.x=mix(.57,.26,e)}
    let land=clamp((t-(dive.start+dive.duration+.13))/.43,0,1);if(land>0){r.root.position.y=mix(r.root.position.y,.1,land);r.root.rotation.z=mix(r.root.rotation.z,side*-1.51,land)}
   }
  }
  r.root.updateMatrixWorld(true)
 }
 snapshotRig(r){return r.parts.map(o=>[o.position.x,o.position.y,o.position.z,o.rotation.x,o.rotation.y,o.rotation.z])}
 restoreRig(r,s){r.parts.forEach((o,i)=>{let q=s[i];o.position.set(q[0],q[1],q[2]);o.rotation.set(q[3],q[4],q[5])});r.root.updateMatrixWorld(true)}
 cameraFrame(dt,ball,mode,replayAngle=0){
  const aspect=this.camera.aspect,portrait=aspect<.86;
  let targetPos=V(.10,portrait?2.25:1.85,portrait?16.6:16.7),targetLook=V(0,portrait?.18:.25,4.5);
  if(mode==='run'){targetPos.z-=.32;targetPos.y-=.09}
  if(mode==='flight'||mode==='settle'){let p=clamp((11-ball.z)/11,0,1);targetPos.z-=p*1.45;targetPos.y+=p*.20;targetPos.x=ball.x*.13;targetLook.x=ball.x*.26;targetLook.y=.25+p*.90;targetLook.z=4.5-p*2.9}
  if(mode==='replay'){targetPos=V(10.9-replayAngle*1.4,3.6+replayAngle*.30,11.4-replayAngle*2.8);targetLook=V(ball.x*.36,1.0,ball.z*.66+1.2);}
  const smooth=1-Math.exp(-dt*(mode==='replay'?4.5:6.7));this.camera.position.lerp(targetPos,smooth);this.look.lerp(targetLook,smooth);this.camera.lookAt(this.look)
 }
 aimFromScreen(x,y){let rect=this.canvas.getBoundingClientRect(),ndc=V((x/rect.width)*2-1,-(y/rect.height)*2+1,.5);ndc.unproject(this.camera);let dir=ndc.sub(this.camera.position).normalize();if(Math.abs(dir.z)<.00001)return null;let q=(.18-this.camera.position.z)/dir.z;if(q<0)return null;let p=this.camera.position.clone().addScaledVector(dir,q);return{x:p.x,y:p.y}}
 render(ball){this.ball.position.copy(ball.p);this.ball.rotation.set(ball.spinAngleX||0,ball.spinAngleY||0,ball.spinAngleZ||0);this.ballShadow.position.set(ball.p.x,.025,ball.p.z);let s=1+Math.max(0,ball.p.y-.1)*.5;this.ballShadow.scale.set(s,s,1);this.ballShadow.material.opacity=.6/(1+ball.p.y*.65);let kp=this.keeper.bones?.pelvis?.getWorldPosition(V())||this.keeper.root.position;let sp=this.kicker.motionRoot?.getWorldPosition(V())||this.kicker.root.position;this.keeperShadow.position.set(kp.x,.019,kp.z);this.kickerShadow.position.set(sp.x,.019,sp.z);this.renderer.render(this.scene,this.camera)}
}
export { T, clamp, mix }
