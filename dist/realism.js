import * as T from './vendor/three.module.js';
import {QUALITY,VENUES} from './graphics-config.js?v=21';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function random(seed){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c}
function texture(c){let t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t}
const loader=new T.TextureLoader();
const load=(url)=>new Promise(resolve=>loader.load(url,t=>{t.colorSpace=T.SRGBColorSpace;resolve(t)},undefined,()=>resolve(null)));
function mesh(g,m,parent,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);parent.add(o);return o}
function plane(w,h,material,parent,x,y,z){let o=mesh(new T.PlaneGeometry(w,h),material,parent,x,y,z);return o}
function patchTex(color,snow=false){
 return texture(canvas(256,256,(c,w,h)=>{
  const rng=random(snow?55:19);let a=c.createRadialGradient(w/2,h/2,5,w/2,h/2,w/2);a.addColorStop(0,color);a.addColorStop(.36,color);a.addColorStop(1,'rgba(0,0,0,0)');c.fillStyle=a;c.fillRect(0,0,w,h);
  c.globalCompositeOperation='destination-out';for(let i=0;i<6200;i++){const x=rng()*w,y=rng()*h;c.fillStyle='rgba(0,0,0,'+(.10+rng()*.5)+')';c.beginPath();c.ellipse(x,y,.4+rng()*3,.3+rng()*2,0,0,Math.PI*2);c.fill()}
 }));
}
function surfaceMap(kind){
 return texture(canvas(256,256,(c,w,h)=>{
  const rng=random(kind==='skin'?83:kind==='leather'?15:92);
  c.fillStyle=kind==='skin'?'#f0e5d9':'#dce1e3';c.fillRect(0,0,w,h);
  if(kind==='fabric'){for(let y=0;y<h;y+=4){c.fillStyle='rgba(255,255,255,.22)';c.fillRect(0,y,w,1);for(let x=(y%8?0:2);x<w;x+=4){c.fillStyle='rgba(35,45,52,.20)';c.fillRect(x,y+1,1,2)}}}
  for(let i=0;i<19000;i++){const a=.025+rng()*.14;c.fillStyle=rng()>.52?'rgba(255,255,255,'+a+')':'rgba(45,36,27,'+a+')';c.fillRect(rng()*w,rng()*h,1+rng()*(kind==='skin'?1.2:2),1)}
 }));
}
let materialMaps=null;
function surfaceUV(g){if(g.attributes.uv)return;const p=g.attributes.position,uv=[];for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);uv.push(Math.atan2(x,z)/(Math.PI*2)+.5,y*.73)}g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))}
export function improvePlayerMaterials(rig){
 if(!materialMaps){materialMaps={fabric:surfaceMap('fabric'),skin:surfaceMap('skin'),leather:surfaceMap('leather')};for(let t of Object.values(materialMaps)){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(3,3);t.anisotropy=4}}
 const seen=new Set();rig.root.traverse(o=>{
  if(!o.isMesh||!o.material?.color)return;const m=o.material,key=m.name.replace(/_\d+$/,'');
  if(key==='Jersey_Decal'){o.userData.softwareSkip=false;o.userData.softwareDecal=true;return}
  const kind=/Shirt|Shorts|Socks|Sock_Band|WristTape|Headband/.test(key)?'fabric':key==='Skin'?'skin':/Boot|Sole|Glove/.test(key)?'leather':null;
  // Authored vertex normals are preserved; restrain high-contrast baked
  // vertex colours that make the close-up face/hair look faceted and plastic.
  o.userData.softSurface=!!kind||key==='Hair';
  if(kind)surfaceUV(o.geometry);if(seen.has(m))return;seen.add(m);
  if(kind){m.map=materialMaps[kind];m.bumpMap=materialMaps[kind];m.bumpScale=kind==='skin'?.001:kind==='leather'?.0018:.0022;m.roughness=kind==='skin'?.68:kind==='leather'?.52:.87;m.metalness=0}
  if(key==='Hair'){m.roughness=.91;m.color.setHex(0x382b26);m.vertexColors=false}
  if(key==='Skin'){m.roughness=.68}
  m.needsUpdate=true
 });
}
// One level of normal-guided surface tessellation, without touching the skeleton,
// body proportions, contact calibration or the underlying licensed animation rig.
function refineRigid(base){
 const pos=base.attributes.position,normal=base.attributes.normal,index=base.index;if(!index||!normal)return base;
 const attrs={};for(const [k,a] of Object.entries(base.attributes)){if(a.isInterleavedBufferAttribute)return base;attrs[k]={a,values:Array.from(a.array)}}
 const indices=[],edges=new Map(),counts=new Map(),key=(a,b)=>a<b?a+':'+b:b+':'+a;
 for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2);for(const [x,y] of [[a,b],[b,c],[c,a]])counts.set(key(x,y),(counts.get(key(x,y))||0)+1)}
 const midpoint=(a,b)=>{const k=key(a,b);if(edges.has(k))return edges.get(k);const ni=attrs.position.values.length/3;for(const [name,{a:att,values}] of Object.entries(attrs)){for(let n=0;n<att.itemSize;n++)values.push((att.array[a*att.itemSize+n]+att.array[b*att.itemSize+n])*.5)}
  if(counts.get(k)>1){const p=V(pos.getX(a),pos.getY(a),pos.getZ(a)),q=V(pos.getX(b),pos.getY(b),pos.getZ(b)),n=V(normal.getX(a),normal.getY(a),normal.getZ(a)),m=V(normal.getX(b),normal.getY(b),normal.getZ(b)),mid=p.clone().add(q).multiplyScalar(.5);
   const corr=mid.clone().sub(p).dot(n);const corr2=mid.clone().sub(q).dot(m);mid.addScaledVector(n,-corr*.27).addScaledVector(m,-corr2*.27);attrs.position.values.splice(ni*3,3,...mid.toArray());let nn=n.add(m).normalize();attrs.normal.values.splice(ni*3,3,...nn.toArray())}
  edges.set(k,ni);return ni};
 for(let i=0;i<index.count;i+=3){const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2),ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);indices.push(a,ab,ca,ab,b,bc,ca,bc,c,ab,bc,ca)}
 const g=new T.BufferGeometry();for(const [k,{a,values}] of Object.entries(attrs))g.setAttribute(k,new T.BufferAttribute(new a.array.constructor(values),a.itemSize,a.normalized));g.setIndex(indices);g.computeBoundingSphere();return g
}
function qualityHead(rig,enabled){rig?.root.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh||!/^Skin|^Hair/.test(o.material?.name||''))return;const p=(o.userData.originalDetail||o.geometry).attributes.position;if(!p||p.count>1500)return;if(!o.userData.originalDetail)o.userData.originalDetail=o.geometry;if(enabled&&!o.userData.refinedDetail)o.userData.refinedDetail=refineRigid(o.userData.originalDetail);o.geometry=enabled?o.userData.refinedDetail:o.userData.originalDetail})}
function decalBoard(){
 const c=canvas(1024,96,()=>{}),ctx=c.getContext('2d'),map=texture(c);map.anisotropy=4;
 const update=t=>{const phase=Math.floor(t/3)%4;const colors=[['#142836','#8be6cf'],['#182b48','#e9f89c'],['#162e2c','#e6f4e2'],['#302137','#f2e0ad']][phase];
  ctx.fillStyle='#0a181e';ctx.fillRect(0,0,1024,96);ctx.fillStyle=colors[0];ctx.fillRect(4,6,1016,84);
  ctx.fillStyle=colors[1];ctx.font='italic 900 53px Arial';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(phase===1?'TOP PEN’S':phase===2?'OWN THE MOMENT':phase===3?'TOP PEN’S':'THE BEAUTIFUL GAME',512,50);
  ctx.fillStyle=colors[1];ctx.fillRect(4,6+(Math.floor(t*4)%4)*2,1016,2);ctx.globalAlpha=.18;for(let y=9;y<90;y+=4){ctx.fillStyle='#071017';ctx.fillRect(4,y,1016,1)}ctx.globalAlpha=1;map.needsUpdate=true;
 };update(0);return{map,update}
}
export class Realism{
 constructor(world){
  this.w=world;this.scene=world.scene;this.software=world.renderer.isSoftware;this.quality='medium';this.venue='night';this.weather='clear';
  this.stands={};this.theme=VENUES.night;this.lastBoard=-1;this.lastTime=0;this.flags=[];this.crowd=new T.Group();this.scene.add(this.crowd);this.groundDetail=new T.Group();this.scene.add(this.groundDetail);this.groundDetail.userData.softwareSkip=true;
  this.board=decalBoard();this.makeStadiumDetails();this.makeTurfDetails();
  this.hemi=this.scene.children.find(o=>o.isHemisphereLight);this.rim=new T.DirectionalLight(0xb8d6ff,.55);this.rim.position.set(-9,6,-11);this.scene.add(this.rim);
  this.assetsReady=this.loadAssets();
 }
 async loadAssets(){
  const [grass,atlas,crew]=await Promise.all([load('art/turf-photo.webp'),load('art/venue-atlas.webp'),load('art/crew-atlas.webp')]);
  if(grass){grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.repeat.set(32,31.3);grass.anisotropy=4;this.grass=grass;const ground=this.w.legacyPitch?.[0];if(ground?.material){ground.material.map=grass;ground.material.bumpMap=grass;ground.material.bumpScale=.016;ground.material.needsUpdate=true}this.scene.userData.turfImage=grass.image}
  if(atlas){const image=atlas.image;const rows=['sunset','winter','street'];for(let i=0;i<3;i++){let t=atlas.clone();const x=i===0?.065:.3175;t.repeat.set(.365,1/3);t.offset.set(x,(2-i)/3);t.needsUpdate=true;t.userData.sourceRect=[x,i/3,.365,1/3];this.stands[rows[i]]=t}}
  if(crew){this.installCrew(crew)}
  this.apply();return true
 }
 makeTurfDetails(){
  const dirt=patchTex('rgba(125,91,53,.68)'),snow=patchTex('rgba(212,227,232,.82)',true);
  this.wear=[];this.frost=[];
  const add=(map,sizeX,sizeZ,x,z,list)=>{const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity:.73,polygonOffset:true,polygonOffsetFactor:-1});let o=plane(sizeX,sizeZ,m,this.groundDetail,x,.009,z);o.rotation.x=-Math.PI/2;o.userData.softwareSkip=true;list.push(o)};
  add(dirt,2.1,1.65,0,11,this.wear);add(dirt,5.9,2.7,0,.45,this.wear);add(dirt,1.25,2.25,-.95,13,this.wear);
  const rng=random(242);for(let i=0;i<20;i++){let x=(rng()-.5)*28,z=-2+rng()*21;if(Math.abs(x)<3.8&&z<13)x+=Math.sign(x||1)*4.4;add(snow,1.5+rng()*2.2,.6+rng()*2.5,x,z,this.frost)}
  if(this.software)return;
  const geo=new T.BufferGeometry(),p=new Float32Array([-.006,0,0,.006,0,0,.009,.037,.007,0,.065,.011,-.006,0,0,.009,.037,.007]),normals=new Float32Array([0,0,1,0,0,1,0,0,1,0,0,1,0,0,1,0,0,1]);geo.setAttribute('position',new T.BufferAttribute(p,3));geo.setAttribute('normal',new T.BufferAttribute(normals,3));
  const mat=new T.MeshStandardMaterial({color:0xffffff,roughness:1,side:T.DoubleSide});this.blades=new T.InstancedMesh(geo,mat,3600);this.blades.instanceMatrix.setUsage(T.StaticDrawUsage);const o=new T.Object3D();
  for(let i=0;i<3600;i++){const x=(rng()-.5)*13,z=6+rng()*11;if(Math.hypot(x,z-11)<.48||Math.abs(z-5.5)<.06){o.position.set(x,-.08,z)}else o.position.set(x,.004,z);o.rotation.y=rng()*Math.PI*2;o.scale.set(.6+rng()*.7,.36+rng()*.5,.65);o.updateMatrix();this.blades.setMatrixAt(i,o.matrix);this.blades.setColorAt(i,new T.Color().setHSL(.22+rng()*.055,.36+rng()*.25,.22+rng()*.17))}
  this.blades.castShadow=false;this.blades.receiveShadow=true;this.scene.add(this.blades)
 }
 makeStadiumDetails(){
  const dark=new T.MeshStandardMaterial({color:0x1b2528,roughness:.95}),metal=new T.MeshStandardMaterial({color:0x425057,roughness:.65}),pad=new T.MeshStandardMaterial({color:0xcfda60,roughness:.93}),skin=new T.MeshStandardMaterial({color:0xa7795e,roughness:.7});
  this.boards=[];let adMat=new T.MeshBasicMaterial({map:this.board.map});
  for(let z of [-4.1,25.8])for(let side of [-1,1]){const g=new T.Group();g.position.set(side*7.5,0,z);if(z>0)g.rotation.y=Math.PI;this.crowd.add(g);mesh(new T.BoxGeometry(6.1,.73,.19),dark,g,0,.39,0);let ad=plane(5.98,.61,adMat,g,0,.39,.104);ad.userData.softwareBillboard=true;ad.userData.live=true;this.boards.push(g)}
  this.crewPoints=[];
  const rng=random(834);for(let z of [-5.25,27.2])for(let i=0;i<6;i++){
   const x=(i<3?-1:1)*(5.4+(i%3)*3.1),photo=i%3===0;this.crewPoints.push({x,z,id:photo?2:i%2,height:photo?1.22:1.78})
  }
  // Geometrically waving supporter flags and animated silhouettes in the foreground.
  for(let z of [-9.4,31])for(let i=0;i<4;i++){const side=i%2?1:-1,x=side*(9.1+Math.floor(i/2)*3.2),root=new T.Group();root.position.set(x,1.0,z);root.rotation.y=z>0?Math.PI:0;root.userData.live=true;this.crowd.add(root);mesh(new T.CylinderGeometry(.018,.018,2.25,5),metal,root,0,1.12,0);
   const geo=new T.PlaneGeometry(1.13,.65,8,4);const mat=new T.MeshBasicMaterial({color:[0xdbe0d4,0x326e95,0xd5b564,0x7cafd0][i],side:T.DoubleSide});const flag=mesh(geo,mat,root,.565,1.79,0);flag.frustumCulled=false;this.flags.push({root,flag,phase:rng()*8})
  }
  this.fans=[];this.crewSprites=[];
 }
 installCrew(atlas){
  const textures=[];for(let i=0;i<4;i++){let t=atlas.clone();const x=(i%2)*.5,y=Math.floor(i/2)*.5;t.repeat.set(.5,.5);t.offset.set(x,.5-y);t.userData.sourceRect=[x,y,.5,.5];t.needsUpdate=true;textures.push(t)}
  const make=(x,z,id,h,fan=false)=>{const m=new T.MeshBasicMaterial({map:textures[id],transparent:true,alphaTest:.08,depthWrite:true,side:T.DoubleSide,toneMapped:false});const root=new T.Group();root.position.set(x,0,z);root.rotation.y=z>0?Math.PI:0;root.userData.crew=!fan;this.crowd.add(root);
   const o=plane(h*.84,h,m,root,0,h*.48,0);o.userData.softwareBillboard=true;o.userData.live=fan;this.crewSprites.push(root);if(fan)this.fans.push({root,phase:(x+z)*.72})};
  for(const a of this.crewPoints)make(a.x,a.z,a.id,a.height);
  for(let z of [-9.1,31])for(let i=0;i<6;i++)make((i<3?-1:1)*(6.3+(i%3)*2.75),z,3,1.54,true)
 }
 // Quiet, occasional camera flashes in the stands, independent of ball physics.
 drawFlashes(ctx,now,active){
  if(this.quality==='low'||this.venue==='street'||this.venue==='arena'||this.venue==='sunset')return;
  const f=now*1.3,whole=Math.floor(f),phase=f-whole;if(phase>.13)return;
  const rand=Math.sin(whole*138.53)*43758.54,r=rand-Math.floor(rand),x=(r-.5)*28,z=this.w.defenseView?30:-10,y=2.4+(r*19%1)*3.5;
  const p=this.w.project(x,y,z),alpha=(1-phase/.13)*(active?.9:.32);if(!Number.isFinite(p[0]+p[1]))return;
  const radius=active?10:6;ctx.save();ctx.globalAlpha=alpha;let g=ctx.createRadialGradient(p[0],p[1],0,p[0],p[1],radius);g.addColorStop(0,'#fff');g.addColorStop(.18,'#f4faffcc');g.addColorStop(1,'#c5eaff00');ctx.fillStyle=g;ctx.fillRect(p[0]-radius,p[1]-radius,radius*2,radius*2);ctx.restore()
 }
 setQuality(id){
  this.quality=id;const q=QUALITY[id]||QUALITY.medium;const r=this.w.renderer;
  this.scene.userData.graphics=q;this.scene.userData.quality=id;
  if(this.software){r.quality=id;r.maxWidth=q.max;r.lastView=null}
  else{r.setPixelRatio(Math.min(devicePixelRatio||1,q.pixel));r.shadowMap.enabled=q.shadow>0;this.w.sun.castShadow=q.shadow>0;if(q.shadow&&this.w.sun.shadow.mapSize.x!==q.shadow){this.w.sun.shadow.mapSize.set(q.shadow,q.shadow);this.w.sun.shadow.map?.dispose();this.w.sun.shadow.map=null;this.w.sun.shadow.needsUpdate=true}}
  if(!this.software){qualityHead(this.w.kicker,q.detail);qualityHead(this.w.keeper,q.detail)}
  if(this.grass)this.grass.anisotropy=q.texture;if(this.blades){this.blades.count=q.grass;this.blades.visible=q.grass>0}
  this.flags.forEach((f,i)=>f.root.visible=q.crowd>0&&i%4<q.crowd+1);
  this.fans.forEach((f,i)=>f.root.visible=q.crowd>=2&&i%3<q.crowd-1);
  this.crowd.traverse(o=>{if(o.userData.crew)o.visible=q.crowd>0});this.w.resize();this.apply()
 }
 setVenue(id,weather){this.venue=VENUES[id]?id:'night';this.weather=weather;this.apply()}
 apply(){
  const w=this.w;if(!w.arena3d)return;const t=VENUES[this.venue],weather=this.weather||'clear',wet=weather==='rain',snow=weather==='snow',arena=t.source==='arena',street=t.source==='street';
  this.theme=t;this.scene.userData.actorShadows=[this.w.kicker?.bones,this.w.keeper?.bones];this.scene.userData.turfTheme={tint:t.turf,wet,snow,street,venue:this.venue};this.scene.userData.lightTheme={direction:t.direction,warm:this.venue==='sunset'||street,wet,snow};
  this.scene.background.setHex(t.sky);this.scene.fog.color.setHex(t.sky);this.scene.fog.density=wet?.018:snow?.012:arena?.005:.0075;
  w.sun.color.setHex(t.sun);w.sun.position.set(...t.direction);w.sun.intensity=t.power*(wet?.86:1);w.fill.color.setHex(t.fill);w.fill.intensity=t.fillPower;this.hemi?.color.setHex(t.hemisphere);if(this.hemi)this.hemi.intensity=t.ambient;this.rim.color.setHex(t.fill);this.rim.intensity=venueRim(this.venue);w.renderer.toneMappingExposure=t.exposure;
  const ground=w.legacyPitch?.[0];if(ground){ground.material.color.setRGB(t.turf[0]*.80,t.turf[1]*.84,t.turf[2]*.79);ground.material.roughness=wet?.42:.94;ground.material.bumpScale=wet?.011:.018;ground.material.needsUpdate=true}
  const tex=(this.stands[t.source]||w.nightTexture);if(tex&&w.forwardStand){w.forwardStand.material.map=tex;w.forwardStand.material.needsUpdate=true}
  w.stadium.visible=!arena;const pan=t.source!=='night'&&!arena,sy=pan?.72:1;w.forwardStand.scale.y=sy;w.forwardStand.position.y=5.875*sy;w.reverseStand.scale.y=sy;w.reverseStand.position.y=8.05*sy;w.arena3d.visible=arena&&!this.software;if(w.arenaGround)w.arenaGround.visible=false;
  this.scene.userData.arenaBackdrop=arena&&this.software?w.arenaBackdrop:null;
  // A continuous playable surface under both venues.
  for(let o of w.legacyPitch||[])o.visible=true;
  w.arena3d.getObjectByName('Pitch')&&(w.arena3d.getObjectByName('Pitch').visible=false);
  this.crowd.visible=!arena;this.flags.forEach((f,i)=>f.root.visible=!street&&QUALITY[this.quality].crowd>0&&i%4<QUALITY[this.quality].crowd+1);this.fans.forEach((f,i)=>f.root.visible=!street&&QUALITY[this.quality].crowd>=2&&i%3<QUALITY[this.quality].crowd-1);this.crowd.traverse(o=>{if(o.userData.crew)o.visible=!street&&QUALITY[this.quality].crowd>0});for(let o of this.frost)o.visible=snow&&!street;for(let o of this.wear)o.visible=!street;this.groundDetail.visible=!this.software;
  if(this.blades)this.blades.visible=QUALITY[this.quality].grass>0&&!street;
  if(this.software)w.renderer.lastView=null
 }
 update(now,active=false){
  if(this.quality==='low')return;
  const tick=Math.floor(now*2);if(tick!==this.lastBoard){this.lastBoard=tick;this.board.update(now)}
  for(const f of this.flags){if(!f.root.visible)continue;const p=f.flag.geometry.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,(x+.565)*.13*Math.sin(now*2.5+x*3.7+y*2.6+f.phase))}p.needsUpdate=true}
  for(const f of this.fans){if(!f.root.visible)continue;f.root.position.y=.025+.026*Math.sin(now*3+f.phase)*(active?2:1);f.root.rotation.z=Math.sin(now*2.7+f.phase)*.025}
 }
}
function venueRim(v){return v==='sunset'?.45:v==='street'?.55:.75}
