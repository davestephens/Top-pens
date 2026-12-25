// CPU raster projection fallback: same Three.js scene graph, camera, geometry, and physics.
import * as T from './vendor/three.module.js';
const lowSphere=new T.SphereGeometry(1,8,6),lowCylinder=new T.CylinderGeometry(1,1,1,8),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const cm=new T.Matrix4(),im=new T.Matrix4(),vm=new T.Matrix4(),vec=new T.Vector3(),light=new T.Vector3(),light2=new T.Vector3(),color=new T.Color(),pcol=new T.Color();
function rgb(hex,m=1,fade=0){let r=(hex>>16)&255,g=(hex>>8)&255,b=hex&255;return 'rgb('+Math.round(clamp(r*m*(1-fade)+66*fade,0,255))+','+Math.round(clamp(g*m*(1-fade)+93*fade,0,255))+','+Math.round(clamp(b*m*(1-fade)+115*fade,0,255))+')'}
function mul(a,x,y,z){return[a[0]*x+a[4]*y+a[8]*z+a[12],a[1]*x+a[5]*y+a[9]*z+a[13],a[2]*x+a[6]*y+a[10]*z+a[14]]}
export class SoftwareRenderer{
 constructor(canvas){this.domElement=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw Error('Canvas 2D unavailable');this.shadowMap={};this.isSoftware=true;this.info={render:{calls:0}};this.pixelRatio=1;this.maxWidth=950;this.quality='medium';this.turfCanvas=document.createElement('canvas');this.turfPixels=null;this.turfMip=[];let tx=document.createElement('canvas');tx.width=tx.height=128;let tc=tx.getContext('2d'),v=992;for(let i=0;i<5100;i++){v=(v*1664525+1013904223)>>>0;let x=(v&127);v=(v*1664525+1013904223)>>>0;let y=(v&127);tc.fillStyle=i%2?'rgba(12,50,15,.22)':'rgba(201,236,166,.25)';tc.fillRect(x,y,1,1+(v%2))}this.grain=this.ctx.createPattern(tx,'repeat');this.bg=document.createElement('canvas');this.lastView=null;this.lastSky=null;this.lastRefresh=0}
 setPixelRatio(){}
 setSize(w,h){let s=Math.min(1,this.maxWidth/w,this.maxWidth*.78/h);this.domElement.width=Math.round(w*s);this.domElement.height=Math.round(h*s);this.bg.width=this.domElement.width;this.bg.height=this.domElement.height;this.lastView=null}
 drawActorShadows(scene,camera,w,h,f){
  if(this.quality==='low'||!scene.userData.actorShadows)return;const main=this.ctx,dir=scene.userData.lightTheme?.direction||[-8,13,8],m=camera.matrixWorldInverse.elements;const canvas=this.shadowCanvas||(this.shadowCanvas=document.createElement('canvas'));if(canvas.width!==Math.ceil(w/2)||canvas.height!==Math.ceil(h/2)){canvas.width=Math.ceil(w/2);canvas.height=Math.ceil(h/2)}const ctx=canvas.getContext('2d');ctx.setTransform(.5,0,0,.5,0,0);ctx.clearRect(0,0,w,h);
  const project=p=>{let q=mul(m,p.x,p.y,p.z);return q[2]<-.075?[w*.5+q[0]*f/-q[2],h*.5-q[1]*f/-q[2],-q[2]]:null};
  const pairs=[['pelvis','head',.28],['head','neck',.16],['upper_arm_L','forearm_L',.09],['upper_arm_R','forearm_R',.09],['forearm_L','hand_L',.07],['forearm_R','hand_R',.07],['thigh_L','shin_L',.13],['thigh_R','shin_R',.13],['shin_L','foot_L',.095],['shin_R','foot_R',.095]];
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#08160e';ctx.globalAlpha=1;
  for(const bones of scene.userData.actorShadows){if(!bones)continue;const pts={};for(const name of new Set(pairs.flatMap(a=>a.slice(0,2)))){if(!bones[name])continue;const p=bones[name].getWorldPosition(new T.Vector3());p.x-=dir[0]/dir[1]*Math.max(0,p.y)*.75;p.z-=dir[2]/dir[1]*Math.max(0,p.y)*.75;p.y=.018;pts[name]=project(p)}
   for(const [a,b,width] of pairs){if(!pts[a]||!pts[b])continue;ctx.lineWidth=clamp(width*f/Math.min(pts[a][2],pts[b][2]),1,35);ctx.beginPath();ctx.moveTo(pts[a][0],pts[a][1]);ctx.lineTo(pts[b][0],pts[b][1]);ctx.stroke()}
  }ctx.restore();main.save();main.globalAlpha=.25;main.filter='blur(1.3px)';main.drawImage(canvas,0,0,w,h);main.restore()
 }
 projectTurf(scene,camera,w,h,f){
  const src=scene.userData.turfImage,theme=scene.userData.turfTheme;if(!src||!theme)return null;
  if(this.turfSource!==src){this.turfMip=[512,256,128,64,32].map(n=>{let c=document.createElement('canvas');c.width=c.height=n;let cx=c.getContext('2d',{willReadFrequently:true});cx.imageSmoothingQuality='high';cx.drawImage(src,0,0,n,n);return{n,pixels:cx.getImageData(0,0,n,n).data}});this.turfSource=src}
  const c=this.turfCanvas,scale=this.quality==='low'?.63:1;c.width=Math.ceil(w*scale);c.height=Math.ceil(h*scale);const cx=c.getContext('2d'),W=c.width,H=c.height,img=cx.createImageData(W,H),d=img.data,m=camera.matrixWorld.elements,ox=m[12],oy=m[13],oz=m[14],tint=theme.tint||[1,1,1],frac=x=>x-Math.floor(x);
  for(let y=0;y<H;y++){const ny=(h*.5-y/scale)/f;const dy=m[5]*ny-m[9];if(dy>=-.001)continue;const t=(-.015-oy)/dy,z0=oz+t*(m[6]*ny-m[10]),x0=ox+t*(m[4]*ny-m[8]);if(t<0)continue;const nextDy=m[5]*(ny-1/(f*scale))-m[9],t2=(-.015-oy)/Math.min(-.00001,nextDy),z2=oz+t2*(m[6]*(ny-1/(f*scale))-m[10]);const footprint=Math.max(t/(f*scale),Math.abs(z2-z0)),mip=this.turfMip[clamp(Math.floor(Math.log2(Math.max(1,footprint*512/1.55))),0,4)],n=mip.n,tex=mip.pixels;
   for(let x=0;x<W;x++){const nx=(x/scale-w*.5)/f,wx=x0+t*m[0]*nx,wz=z0+t*m[2]*nx;if(Math.abs(wx)>24||wz<-17.5||wz>29.5)continue;const k=(y*W+x)*4,ix=(frac(wx/1.55)*(n-1))|0,iz=(frac(wz/1.55)*(n-1))|0,ti=(iz*n+ix)*4;
    // Distant grass filtered towards its mean, reducing moire and tiling.
    const far=clamp((t-8)/30,.02,.70),stripe=theme.street?1:((Math.floor((wz+15)/3.3)&1)? .89:1.05),varn=.94+.08*Math.sin(wx*.64+wz*.36)*Math.sin(wz*.57-wx*.2),wear=theme.street?0:Math.max(Math.exp(-(wx*wx*2.5+(wz-11)**2*4.2))*.48,Math.exp(-(wx*wx*.14+(wz-.25)**2*.52))*.31);
    const frost=theme.snow?clamp((Math.sin(wx*.74+wz*.31)*Math.sin(wz*.89-wx*.23)-.28)*.92,0,.50)*(.60+.40*tex[ti+1]/155):0,wet=theme.wet?.82:1,shade=stripe*varn*wet;
    let rr=(tex[ti]*(1-far)+57*far)*tint[0]*shade,gg=(tex[ti+1]*(1-far)+104*far)*tint[1]*shade,bb=(tex[ti+2]*(1-far)+43*far)*tint[2]*shade;
    if(theme.street){rr=rr*.52+31;gg=gg*.48+30;bb=bb*.57+37}
    if(theme.wet){const gloss=Math.pow(Math.max(0,Math.sin(wx*.88+wz*.24)),12)*Math.max(0,1-t/48)*11;rr+=gloss*.7;gg+=gloss;bb+=gloss*1.4}
    rr=rr*(1-wear)+99*wear;gg=gg*(1-wear)+79*wear;bb=bb*(1-wear)+45*wear;
    d[k]=rr*(1-frost)+204*frost;d[k+1]=gg*(1-frost)+220*frost;d[k+2]=bb*(1-frost)+224*frost;d[k+3]=255;
   }
  }cx.putImageData(img,0,0);return c
 }
 render(scene,camera){
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  let ctx=this.ctx,w=this.domElement.width,h=this.domElement.height,f=h/(2*Math.tan(camera.fov*Math.PI/360)),near=.075,queue=[],ground=[],staticQueue=[],staticGround=[],dynamic=false;
  const hex=scene.background?.isColor?scene.background.getHex():0x34516c;
  let view=camera.matrixWorld.elements;let changed=!this.lastView||this.lastSky!==hex||Math.max(...view.map((n,i)=>Math.abs(n-this.lastView[i])))>.035;let refresh=changed&&(performance.now()-this.lastRefresh>60||!this.lastView);
  const lightTheme=scene.userData.lightTheme||{};light.set(...(lightTheme.direction||[-.5,1,.5])).normalize().transformDirection(camera.matrixWorldInverse);light2.set(.5,.6,-.8).transformDirection(camera.matrixWorldInverse);
  const shadeRGB=(hex,l,fade)=>{if(!lightTheme.warm&&!lightTheme.snow&&!lightTheme.wet)return rgb(hex,l,fade);let r=(hex>>16)&255,g=(hex>>8)&255,b=hex&255,rr=lightTheme.warm?1.12:lightTheme.wet?.92:.94,gg=lightTheme.warm?1.025:1,bb=lightTheme.warm?.85:1.09;return 'rgb('+Math.round(clamp(r*l*rr*(1-fade)+66*fade,0,255))+','+Math.round(clamp(g*l*gg*(1-fade)+93*fade,0,255))+','+Math.round(clamp(b*l*bb*(1-fade)+115*fade,0,255))+')'};
  const project=p=>[w*.5+p[0]*f/-p[2],h*.5-p[1]*f/-p[2]];
  function clip(points){let out=[];for(let i=0;i<points.length;i++){let a=points[i],b=points[(i+1)%points.length],ai=a[2]<-near,bi=b[2]<-near;if(ai)out.push(a);if(ai!==bi){let q=(-near-a[2])/(b[2]-a[2]);out.push([a[0]+(b[0]-a[0])*q,a[1]+(b[1]-a[1])*q,-near])}}return out}
  const visible2=pts=>!(pts.every(p=>p[0]<-2)||pts.every(p=>p[0]>w+2)||pts.every(p=>p[1]<-2)||pts.every(p=>p[1]>h+2));
  function triangle(a,b,c,m,matHex,isGround,layer=0,norm=null,decal=null){
   if(a[2]>-near&&b[2]>-near&&c[2]>-near)return;
   let abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2],acx=c[0]-a[0],acy=c[1]-a[1],acz=c[2]-a[2],nx=aby*acz-abz*acy,ny=abz*acx-abx*acz,nz=abx*acy-aby*acx,len=Math.hypot(nx,ny,nz);
   if(len<1e-10)return;nx/=len;ny/=len;nz/=len;
   if(m.side!==T.DoubleSide&&nx*a[0]+ny*a[1]+nz*a[2]>=0)return;
   let mostly=a[2]<-near&&b[2]<-near&&c[2]<-near,ps=(mostly?[a,b,c]:clip([a,b,c])).map(project);if(ps.length<3||!visible2(ps))return;
   if(norm){nx=norm[0];ny=norm[1];nz=norm[2]}
   let depth=-(a[2]+b[2]+c[2])/3,l=m.isMeshBasicMaterial?1:clamp(.59+.58*Math.max(0,nx*light.x+ny*light.y+nz*light.z)+.22*Math.max(0,nx*light2.x+ny*light2.y+nz*light2.z),.48,1.35);
   const fade=clamp((depth-20)*.009,0,.36);
   let obj=decal&&mostly?{kind:5,pts:ps,d:depth-.002,image:decal.image,uv:decal.uv,opacity:1,layer}: {kind:0,pts:ps,d:depth,color:shadeRGB(matHex,l,fade),opacity:m.transparent?m.opacity:1,layer};
   (dynamic?(isGround?ground:queue):(isGround?staticGround:staticQueue)).push(obj)
  }
  function mesh(obj){
   if(!obj.visible||!obj.material||obj.userData.softwareSkip||obj.userData.mowingStripe)return;let m=Array.isArray(obj.material)?obj.material[0]:obj.material;
   if(m.visible===false||m.opacity===0)return;
   vm.multiplyMatrices(camera.matrixWorldInverse,obj.matrixWorld);let trans=vm.elements;
   if(obj.isInstancedMesh){
    // 3D-derived crowd impostors for the thousands of distant spectators.
    let head=obj.geometry.type==='SphereGeometry';
    for(let i=0;i<obj.count;i++){obj.getMatrixAt(i,im);cm.multiplyMatrices(vm,im);let a=cm.elements,p=[a[12],a[13],a[14]];if(p[2]>-near)continue;let q=project(p),sx=Math.hypot(a[0],a[1],a[2])*f/-p[2],sy=Math.hypot(a[4],a[5],a[6])*f/-p[2];if(q[0]<-8||q[0]>w+8||q[1]<-8||q[1]>h+8)continue;obj.getColorAt(i,color);(dynamic?queue:staticQueue).push({kind:head?2:1,x:q[0],y:q[1],rx:sx*(head?1:.50),ry:sy*(head?1:.50),d:-p[2],color:rgb(color.getHex(),head?1.0:.87,clamp((-p[2]-20)*.009,0,.3)),opacity:1})}return
   }
   let geo=obj.geometry, type=geo.type,matHex=m.userData.softwareColor??m.color?.getHex()??0xffffff;
   if(obj.userData.backdrop||obj.userData.softwareBillboard){
     if(!m.map?.image)return;
     if(scene.userData.replayBackdrop&&obj.userData.backdrop){
       const bottom=project(mul(trans,0,-geo.parameters.height/2,0));
       const height=clamp(bottom[1],h*.30,h*.86);
       (dynamic?queue:staticQueue).push({kind:4,x:0,y:0,width:w,height,image:m.map.image,source:m.map.userData.sourceRect||[0,0,1,1],d:-trans[14],opacity:1});return
     }
     let a=project(mul(trans,-geo.parameters.width/2,geo.parameters.height/2,0)),b=project(mul(trans,geo.parameters.width/2,-geo.parameters.height/2,0));
     (dynamic?queue:staticQueue).push({kind:4,x:a[0],y:a[1],width:b[0]-a[0],height:b[1]-a[1],image:m.map.image,source:m.map.userData.sourceRect||[0,0,1,1],d:-trans[14],opacity:1});return
   }
   let flat=type==='PlaneGeometry'&&Math.abs(obj.rotation.x+Math.PI/2)<.05;
   let rootY=obj.getWorldPosition(vec).y,groundish=flat||((type==='BoxGeometry'||type==='CircleGeometry')&&rootY<.045);
   // Grass and pitch paint are rendered first; shadow stamps remain true world-space planes.
   if(flat&&m.map&&!m.isMeshBasicMaterial&&rootY<0)matHex=0x3b7733;
   if(flat&&m.isMeshBasicMaterial&&m.map){let p=[trans[12],trans[13],trans[14]];if(p[2]<-near){let z=project(p),scaleX=obj.geometry.parameters.width*f/-p[2]*.45,scaleY=obj.geometry.parameters.height*f/-p[2]*.12;(dynamic?ground:staticGround).push({kind:2,x:z[0],y:z[1],rx:scaleX,ry:scaleY,d:-p[2],color:'#05120c',opacity:.38,layer:3,shadow:true})}return}
   if(type==='SphereGeometry'&&geo.parameters.radius===1)geo=lowSphere;
   if(type==='CylinderGeometry'&&geo.parameters.radiusTop===1&&geo.parameters.radiusBottom===1)geo=lowCylinder;
   if(m.map&&m.isMeshBasicMaterial&&type==='PlaneGeometry')return; // shirt number decal is GPU-only in fallback
   if(!geo.boundingSphere)geo.computeBoundingSphere();let bs=geo.boundingSphere,cen=mul(trans,bs.center.x,bs.center.y,bs.center.z),rad=bs.radius*Math.max(Math.hypot(trans[0],trans[1],trans[2]),Math.hypot(trans[4],trans[5],trans[6]),Math.hypot(trans[8],trans[9],trans[10]));
   if(obj.frustumCulled!==false&&!groundish&&cen[2]-rad>-.075)return;
   if(obj.frustumCulled!==false&&!groundish&&cen[2]<-.1){let q=project(cen),sr=rad*f/Math.max(.1,-cen[2]-rad);if(q[0]+sr<0||q[0]-sr>w||q[1]+sr<0||q[1]-sr>h)return}
   const pa=geo.attributes.position,index=geo.index;if(!pa)return;
   let verts=Array.from({length:pa.count},(_,i)=>{if(obj.isSkinnedMesh){obj.getVertexPosition(i,vec);return mul(trans,vec.x,vec.y,vec.z)}return mul(trans,pa.getX(i),pa.getY(i),pa.getZ(i))});
   let layer=groundish?(rootY<-.01?0:rootY<.001?1:2):0;
   let n=index?index.count:pa.count;
   const vc=geo.attributes.color;
   let faceColors=obj.userData.faceColors;if(vc&&m.vertexColors&&!faceColors){
    faceColors=new Uint32Array(n/3);for(let i=0;i<n;i+=3){let a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;pcol.setRGB((vc.getX(a)+vc.getX(b)+vc.getX(c))/3,(vc.getY(a)+vc.getY(b)+vc.getY(c))/3,(vc.getZ(a)+vc.getZ(b)+vc.getZ(c))/3).multiply(m.color);faceColors[i/3]=pcol.getHex()}obj.userData.faceColors=faceColors;
   }
   const smooth=!!obj.userData.softSurface&&scene.userData.quality!=='low';
   const decal=obj.userData.softwareDecal&&m.map?.image&&geo.attributes.uv;
   let normals=smooth?new Float32Array(verts.length*3):null;
   if(normals)for(let i=0;i<n;i+=3){let ia=index?index.getX(i):i,ib=index?index.getX(i+1):i+1,ic=index?index.getX(i+2):i+2,a=verts[ia],b=verts[ib],c=verts[ic],x=(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),y=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),z=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);for(let j of [ia,ib,ic]){normals[j*3]+=x;normals[j*3+1]+=y;normals[j*3+2]+=z}}
   for(let i=0;i<n;i+=3){let ia=index?index.getX(i):i,ib=index?index.getX(i+1):i+1,ic=index?index.getX(i+2):i+2,a=verts[ia],b=verts[ib],c0=verts[ic],norm=null,map=null,col=faceColors?faceColors[i/3]:matHex;
    if(normals){const x=normals[ia*3]+normals[ib*3]+normals[ic*3],y=normals[ia*3+1]+normals[ib*3+1]+normals[ic*3+1],z=normals[ia*3+2]+normals[ib*3+2]+normals[ic*3+2],len=Math.hypot(x,y,z);if(len>.000001)norm=[x/len,y/len,z/len];if(faceColors){col=(col&0xfefefe)>>1;col+=((matHex&0xfefefe)>>1)}}
    if(decal){const uv=geo.attributes.uv,img=m.map.image;map={image:img,uv:[ia,ib,ic].map(j=>[uv.getX(j)*img.width,uv.getY(j)*img.height])}}
    triangle(a,b,c0,m,col,groundish,layer,norm,map)}
  }
  function lines(obj){
   vm.multiplyMatrices(camera.matrixWorldInverse,obj.matrixWorld);let trans=vm.elements,pa=obj.geometry.attributes.position,mat=obj.material;
   if(!pa)return;const segment=obj.isLineSegments?2:1;
   for(let i=0;i<pa.count-1;i+=segment){let a=mul(trans,pa.getX(i),pa.getY(i),pa.getZ(i)),b=mul(trans,pa.getX(i+1),pa.getY(i+1),pa.getZ(i+1));if(a[2]>-near||b[2]>-near)continue;let x=project(a),y=project(b);if(!visible2([x,y]))continue;(dynamic?queue:staticQueue).push({kind:3,pts:[x,y],d:-(a[2]+b[2])/2,color:rgb(mat.color.getHex(),.92),opacity:mat.opacity||1})}
  }
  scene.traverseVisible(o=>{dynamic=false;for(let p=o;p;p=p.parent){if(p.userData.live){dynamic=true;break}}if(!dynamic&&!refresh)return;if(o.isMesh)mesh(o);else if(o.isLine)lines(o)});
  ground.sort((a,b)=>a.layer-b.layer||b.d-a.d);queue.sort((a,b)=>b.d-a.d);
  function draw(q){ctx.globalAlpha=q.opacity;ctx.fillStyle=q.color;ctx.strokeStyle=q.color;
   if(q.kind===0){ctx.beginPath();ctx.moveTo(...q.pts[0]);for(let j=1;j<q.pts.length;j++)ctx.lineTo(...q.pts[j]);ctx.closePath();ctx.fill();if(q.opacity===1&&q.layer===0){ctx.lineWidth=.62;ctx.stroke();}}
   else if(q.kind===1)ctx.fillRect(q.x-q.rx,q.y-q.ry,q.rx*2,q.ry*2);
   else if(q.kind===2){if(q.shadow){const g=ctx.createRadialGradient(q.x,q.y,0,q.x,q.y,Math.max(1,q.rx));g.addColorStop(0,'#071609bd');g.addColorStop(.58,'#07160968');g.addColorStop(1,'#07160900');ctx.fillStyle=g}ctx.beginPath();ctx.ellipse(q.x,q.y,Math.max(.4,q.rx),Math.max(.4,q.ry),0,0,Math.PI*2);ctx.fill()}
   else if(q.kind===4){const r=q.source||[0,0,1,.545];if(q.width>0&&q.height>0)ctx.drawImage(q.image,q.image.width*r[0],q.image.height*r[1],q.image.width*r[2],q.image.height*r[3],q.x,q.y,q.width,q.height)}
   else if(q.kind===5){const [a,b,c]=q.pts,[[u,v],[u1,v1],[u2,v2]]=q.uv,det=(u1-u)*(v2-v)-(v1-v)*(u2-u);if(Math.abs(det)<.00001)return;const A=((b[0]-a[0])*(v2-v)-(c[0]-a[0])*(v1-v))/det,B=((b[1]-a[1])*(v2-v)-(c[1]-a[1])*(v1-v))/det,C=((c[0]-a[0])*(u1-u)-(b[0]-a[0])*(u2-u))/det,D=((c[1]-a[1])*(u1-u)-(b[1]-a[1])*(u2-u))/det;ctx.save();ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.closePath();ctx.clip();ctx.transform(A,B,C,D,a[0]-A*u-C*v,a[1]-B*u-D*v);ctx.drawImage(q.image,0,0);ctx.restore()}
   else{ctx.beginPath();ctx.moveTo(...q.pts[0]);ctx.lineTo(...q.pts[1]);ctx.lineWidth=.75;ctx.stroke()}
  }
  if(refresh){
   // Cache the static projected stadium between small camera movements.
   staticGround.sort((a,b)=>a.layer-b.layer||b.d-a.d);staticQueue.sort((a,b)=>b.d-a.d);
   let main=ctx;ctx=this.bg.getContext('2d');ctx.globalAlpha=1;let sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,rgb(hex,.88));sky.addColorStop(.65,rgb(hex,1.2));sky.addColorStop(1,rgb(hex,1.47));ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
   // For non-WebGL devices, use a rendered view of the CC0 stadium model.
   const backdrop=scene.userData.arenaBackdrop;if(backdrop){const hh=backdrop.height*.50,destH=h*.485,sw=Math.min(backdrop.width,w*hh/destH);ctx.drawImage(backdrop,(backdrop.width-sw)/2,0,sw,hh,0,0,w,destH);}

   for(let d of staticGround.filter(q=>q.layer<2))draw(d);
   const turf=this.projectTurf(scene,camera,w,h,f);
   if(turf){ctx.drawImage(turf,0,0,w,h)}else{ctx.save();ctx.globalAlpha=.30;ctx.beginPath();for(let q of staticGround.filter(q=>q.layer===0&&q.kind===0)){ctx.moveTo(...q.pts[0]);for(let j=1;j<q.pts.length;j++)ctx.lineTo(...q.pts[j]);ctx.closePath()}ctx.clip();ctx.fillStyle=this.grain;ctx.fillRect(0,0,w,h);ctx.restore()}
   for(let d of staticGround.filter(q=>q.layer>=2))draw(d);for(let d of staticQueue)draw(d);
   ctx.globalAlpha=1;ctx=main;this.lastView=Array.from(view);this.lastSky=hex;this.lastRefresh=performance.now();
  }
  ctx.globalAlpha=1;ctx.drawImage(this.bg,0,0);this.drawActorShadows(scene,camera,w,h,f);for(let d of ground)draw(d);for(let d of queue)draw(d);ctx.globalAlpha=1;let vign=ctx.createRadialGradient(w*.5,h*.43,h*.28,w*.5,h*.43,h*.94);vign.addColorStop(0,'#07131a00');vign.addColorStop(1,'#07131a37');ctx.fillStyle=vign;ctx.fillRect(0,0,w,h)
 }
}
