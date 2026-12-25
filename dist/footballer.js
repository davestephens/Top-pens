// Original articulated footballer meshes. Ring topology is tailored to the anatomy;
// the elbow and knee surfaces are continuously deformed (not detached round limbs).
import * as T from './vendor/three.module.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const M=(color,roughness=.78)=>new T.MeshStandardMaterial({color,roughness});
const G=(p,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);p.add(g);return g};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const sstep=t=>t*t*(3-2*t);
function item(p,geo,mat,x=0,y=0,z=0){let m=new T.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;p.add(m);return m}
function loftGeometry(rings,n=14,modify=null){
 const a=[],indices=[];
 for(let i=0;i<rings.length;i++){let [y,rx,rz,cz=0,cx=0]=rings[i];for(let j=0;j<n;j++){let ang=j/n*Math.PI*2,px=Math.cos(ang)*rx,pz=Math.sin(ang)*rz;let q=modify?modify(px,y,pz,ang,i):[px,y,pz];a.push(q[0]+cx,q[1],q[2]+cz)}}
 for(let i=0;i<rings.length-1;i++) for(let j=0;j<n;j++){let A=i*n+j,B=i*n+(j+1)%n,C=A+n,D=B+n;indices.push(A,C,B,B,C,D)}
 // Rings are listed from bottom to top. Close the two fabric/skin surfaces.
 for(let j=1;j<n-1;j++){indices.push(0,j,j+1);let u=(rings.length-1)*n;indices.push(u,u+j+1,u+j)}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(a,3));geo.setIndex(indices);geo.computeVertexNormals();return geo
}
function loft(p,rings,mat,n=14,modify=null){return item(p,loftGeometry(rings,n,modify),mat)}
function small(p,geo,mat,x,y,z,sx=1,sy=1,sz=1){const m=item(p,geo,mat,x,y,z);m.scale.set(sx,sy,sz);return m}
const bead=new T.SphereGeometry(1,10,7);const box=new T.BoxGeometry(1,1,1);
function bar(p,a,b,r,mat){let d=b.clone().sub(a),m=item(p,new T.CylinderGeometry(r,r*.87,d.length(),7),mat);m.position.copy(a).add(b).multiplyScalar(.5);m.quaternion.setFromUnitVectors(V(0,1,0),d.normalize());return m}
// Mesh spanning the elbow or knee is weighted smoothly through the joint.
function flexible(p,rings,mat,joint,length,blend=.065,n=12){
 const mesh=loft(p,rings,mat,n), pos=mesh.geometry.attributes.position,rest=pos.array.slice(),out=V(),tmp=V();
 mesh.userData.deform=()=>{
  for(let i=0;i<pos.count;i++){
   out.fromArray(rest,i*3);let w=sstep(clamp((-out.y-length+blend)/(2*blend),0,1));
   if(w>0){tmp.copy(out).add(V(0,length,0)).applyQuaternion(joint.quaternion).add(V(0,-length,0));out.lerp(tmp,w)}
   pos.setXYZ(i,out.x,out.y,out.z);
  }
  pos.needsUpdate=true;mesh.geometry.computeVertexNormals();
 };
 mesh.frustumCulled=false;
 return mesh
}
function boot(p,color,sole,lace){
 let rings=[[-.104,.047,.04,.008],[-.094,.060,.091,.056],[-.073,.065,.115,.073],[-.043,.058,.111,.075],[-.006,.048,.053,.013],[.018,.046,.041,0]];
 // A raised ankle opening, toe box and flatter sole form a genuine boot silhouette.
 loft(p,rings,color,14,(x,y,z)=>[x*(z>.055?1.04:1),y+(z>.07?-.007:0),z]);
 loft(p,[[-.107,.056,.105,.068],[-.094,.063,.114,.071],[-.081,.063,.114,.071]],sole,14);
 for(let x of [-.036,.036])for(let z of [-.012,.068,.145])small(p,box,sole,x,-.114,z,.026,.014,.030);
 for(let j=0;j<3;j++)bar(p,V(-.031,-.026,.041+j*.024),V(.031,-.027,.047+j*.024),.0035,lace);
}
function digit(p,num,x,y,z,mat,face=1){
 // Geometric numbers remain visible even without texture mapping.
 let n={1:[1,2],9:[0,1,2,3,5,6],0:[0,1,2,3,4,5]}[num]||[0,1,2,3,4,5];
 const parts=[[0,.071,.078,.017],[.043,.037,.017,.075],[.043,-.037,.017,.075],[0,-.075,.078,.017],[-.043,-.037,.017,.075],[-.043,.037,.017,.075],[0,-.001,.078,.016]];
 for(let i of n){let [dx,dy,sx,sy]=parts[i];small(p,box,mat,x+dx,y+dy,z, sx,sy,.0035)}
}
export function footballer(scene,keeper=false){
 const root=G(scene),pelvis=G(root,0,1.015),body=G(pelvis);
 const shirt=M(keeper?0xe5b427:0x087eae,.87),panels=M(keeper?0x87600e:0x07577f,.84),trim=M(keeper?0x1d2630:0xeef7fc,.69),shorts=M(keeper?0x1b2531:0x102b48,.84),skin=M(keeper?0x936448:0xbc815d,.78),hair=M(keeper?0x382b22:0x221b17,.97),dark=M(0x292020,.9),laces=M(0xc5d2da,.82),bootMat=M(keeper?0x22282e:0xdde8e6,.42),sole=M(keeper?0x92c462:0x2e5359,.68),glove=M(0xf3f4e8,.69),gloveBack=M(keeper?0x374744:0x1d313b,.73);
 // Athletic ribcage, narrow waist and sloping shoulders, one shirt shell.
 const jersey=[[-.075,.158,.102,-.001],[-.035,.160,.108,-.002],[.019,.148,.101,0],[.115,.155,.105,.002],[.213,.178,.116,.008],[.300,.196,.121,.012],[.362,.204,.116,.008],[.397,.186,.101,0],[.432,.122,.075,0],[.456,.063,.062,-.002]];
 const j=loft(body,jersey,shirt,24,(x,y,z,a,i)=>[x,y,z*(Math.sin(a)>0?1:.89)]);
 // Folded collar, hem, sleeve edging and thin side panels.
 loft(body,[[-.079,.158,.104],[-.058,.161,.108]],panels,24);
 loft(body,[[.426,.077,.066],[.451,.071,.06],[.461,.064,.057]],trim,20);
 for(let side of [-1,1]){
  bar(body,V(side*.143,.025,-.062),V(side*.177,.273,-.077),.007,panels);
  bar(body,V(side*.158,.355,-.071),V(side*.195,.367,-.060),.013,trim)
 }
 loft(pelvis,[[-.123,.131,.087],[-.092,.166,.102],[-.047,.170,.108],[.028,.160,.104],[.048,.155,.099]],shorts,20);
 // Number on the visible back of the shirt. Two physically embossed numerals.
 if(!keeper){digit(body,1,.068,.204,-.128,trim);digit(body,0,-.043,.204,-.128,trim)}else digit(body,1,0,.230,-.117,trim);
 small(body,box,trim,.102,.322,.123,.041,.034,.004);
 // Neck rises into a deliberately sculpted head, not a ball.
 loft(body,[[.428,.054,.051],[.459,.054,.052],[.492,.045,.047],[.52,.052,.058,.002]],skin,16);
 const head=G(body,0,.514,.002);
 const headR=[[0,.039,.043,.013],[.019,.058,.058,.006],[.044,.077,.067,.003],[.077,.082,.077,.002],[.114,.084,.080,0],[.148,.082,.079,-.004],[.176,.066,.071,-.008],[.194,.036,.047,-.01],[.202,.004,.005,-.009]];
 loft(head,headR,skin,24,(x,y,z,a)=>{
   if(z>0){const front=Math.pow(Math.max(0,Math.sin(a)),4);z+=front*(y>.065&&y<.116?.014:0);z-=front*(y>.12&&y<.145?.005:0)}
   return[x,y,z]
 });
 // Hair follows the cranium with a shorter fade at the sides.
 const hairs=[[.085,.083,.078,-.003],[.112,.086,.083,-.004],[.151,.087,.085,-.005],[.182,.072,.077,-.008],[.203,.040,.055,-.009],[.207,.005,.008,-.008]];
 loft(head,hairs,hair,24,(x,y,z,a,i)=>[x,y+(Math.sin(a)>.05&&i<=1?.058*Math.sin(a):0),z]);
 for(let side of [-1,1]){
  small(head,bead,skin,side*.081,.080,-.003,.015,.030,.018);
  small(head,bead,dark,side*.035,.111,.078,.015,.004,.005);
  small(head,bead,dark,side*.035,.121,.077,.020,.003,.004)
 }
 // Angular nose and subtle mouth.
 loft(head,[[.061,.012,.010,.087],[.075,.019,.014,.093],[.095,.011,.016,.089],[.116,.008,.009,.081]],skin,10);
 small(head,bead,dark,0,.049,.073,.019,.003,.003);
 const arms=[],legs=[],flex=[];
 for(let side of [-1,1]){
  const shoulder=G(body,side*.186,.361,0),elbow=G(shoulder,0,-.27,0),hand=G(elbow,0,-.244,0);
  // Fabric sleeve tapers off an anatomically shaped upper arm.
  let ar=[[-.514,.029,.025],[-.48,.036,.031],[-.431,.045,.040],[-.363,.054,.047],[-.31,.049,.043],[-.27,.043,.043],[-.225,.052,.044],[-.17,.058,.049],[-.09,.064,.055],[-.035,.066,.06],[.035,.042,.042]];
  flex.push(flexible(shoulder,keeper?ar:ar.filter(r=>r[0]<=-.17).concat([[-.136,.059,.050]]),keeper?shirt:skin,elbow,.27,.062,14));
  if(!keeper){loft(shoulder,[[-.137,.067,.061],[-.105,.072,.065],[-.040,.079,.069],[.018,.060,.057],[.041,.032,.031]],shirt,14);loft(shoulder,[[-.143,.065,.06],[-.126,.068,.063]],trim,14)}
  else{flex.push(flexible(shoulder,[[-.515,.034,.030],[-.487,.037,.033],[-.464,.040,.034]],panels,elbow,.27,.06,12))}
  if(keeper){
   loft(hand,[[-.137,.028,.024],[-.116,.056,.032],[-.079,.063,.040],[-.040,.057,.038],[.014,.034,.031]],glove,12);
   loft(hand,[[-.039,.052,.040],[.008,.042,.035],[.023,.039,.034]],gloveBack,12);
   small(hand,bead,glove,side*-.053,-.060,.006,.023,.055,.025)
  }else{
   loft(hand,[[-.119,.024,.019],[-.093,.034,.022],[-.056,.037,.025],[-.012,.029,.024],[.009,.029,.025]],skin,12);
   small(hand,bead,skin,side*-.035,-.045,.012,.019,.038,.018)
  }
  arms.push({side,shoulder,elbow,hand});
  const hip=G(pelvis,side*.091,-.085,0),knee=G(hip,0,-.424,.004),foot=G(knee,0,-.399,-.005);
  // Continuous thigh to ankle shape. The knee bends with the bone and calf mass is behind it.
  let lp=[[-.824,.041,.046],[-.783,.044,.049],[-.728,.050,.053,-.004],[-.655,.061,.067,-.014],[-.598,.073,.077,-.019],[-.535,.069,.070,-.010],[-.480,.053,.059,.002],[-.424,.058,.057,.007],[-.38,.065,.069,.002],[-.30,.074,.082,-.001],[-.23,.083,.090,-.001],[-.15,.091,.096,-.005],[-.05,.093,.094,-.003],[.037,.077,.074,-.006]];
  flex.push(flexible(hip,lp.filter(r=>r[0]>=-.535&&r[0]<=-.23),skin,knee,.424,.085,16));
  // Tailored fabric shorts; separate sewn leg and shaped cuffs.
  loft(hip,[[-.244,.094,.100],[-.220,.099,.105],[-.146,.104,.108],[-.065,.105,.107],[.033,.090,.088],[.052,.071,.074]],shorts,16);
  loft(hip,[[-.246,.095,.101],[-.223,.099,.105]],panels,16);
  bar(hip,V(side*.101,-.214,-.010),V(side*.103,-.064,-.005),.008,trim);
  flex.push(flexible(hip,[[-.824,.044,.050],[-.782,.047,.052],[-.728,.053,.057,-.004],[-.654,.064,.070,-.014],[-.598,.076,.080,-.019],[-.535,.072,.074,-.010],[-.484,.058,.063,.002]],shirt,knee,.424,.085,16));
  flex.push(flexible(hip,[[-.514,.063,.068,-.001],[-.490,.059,.064,.001],[-.476,.058,.063,.002]],trim,knee,.424,.085,16));
  boot(foot,bootMat,sole,laces);
  legs.push({side,hip,knee,foot})
 }
 const rig={root,pelvis,body,arms,legs,kit:shirt,head,flex,parts:[root,pelvis,body,...arms.flatMap(a=>[a.shoulder,a.elbow,a.hand]),...legs.flatMap(l=>[l.hip,l.knee,l.foot])],deform(){for(let m of flex)m.userData.deform();root.updateMatrixWorld(true)}};
 rig.deform();return rig
}
