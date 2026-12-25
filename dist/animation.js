// Original pose-sequence animation. The renderer uses a shared scale across
// frames so bent/grounded players really become shorter, instead of being scaled up.
export function loadAtlas(src,cols,rows,onReady=()=>{}){
  let atlas={image:new Image(),frames:[],ref:0,ready:false,failed:false};
  atlas.image.onerror=()=>{atlas.failed=true;onReady(atlas)};
  atlas.image.onload=()=>{
    let img=atlas.image,w=img.naturalWidth,h=img.naturalHeight;
    let c=document.createElement('canvas');c.width=w;c.height=h;
    let cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(img,0,0);
    let data=cx.getImageData(0,0,w,h).data;
    for(let k=0;k<cols*rows;k++){
      let sx=Math.floor((k%cols)*w/cols),sy=Math.floor(Math.floor(k/cols)*h/rows),
      ex=Math.floor((k%cols+1)*w/cols),ey=Math.floor((Math.floor(k/cols)+1)*h/rows);
      let l=ex,t=ey,r=sx,b=sy;
      for(let y=sy;y<ey;y++)for(let x=sx;x<ex;x++){
        if(data[(y*w+x)*4+3]>96){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
      }
      if(r-l<8||b-t<8){l=sx;t=sy;r=ex-1;b=ey-1}
      l=Math.max(sx,l-2);t=Math.max(sy,t-2);r=Math.min(ex-1,r+2);b=Math.min(ey-1,b+2);
      atlas.frames.push({x:l,y:t,w:r-l+1,h:b-t+1})
    }
    atlas.ref=atlas.frames[0].h;atlas.ready=true;onReady(atlas)
  };
  atlas.image.src=src;
  return atlas
}
// Anchor coordinates specify a physical point such as the plant boot or hip.
export function drawPose(ctx,atlas,index,x,y,standingHeight,ax=.5,ay=1,mirror=false,scale=1,angle=0){
  if(!atlas?.ready)return false;let f=atlas.frames[index];if(!f)return false;
  let s=standingHeight/atlas.ref*scale;
  ctx.save();ctx.translate(x,y);if(angle)ctx.rotate(angle);if(mirror)ctx.scale(-1,1);
  ctx.drawImage(atlas.image,f.x,f.y,f.w,f.h,-f.w*s*ax,-f.h*s*ay,f.w*s,f.h*s);ctx.restore();return true
}
export function keeperFrame(k,charge,stateTime,impact=0){
  if(k.direction===0||k.age<=0)return {frame:charge?1:0,air:0,ground:true,mirror:false};
  let f=k.progress,age=k.age,duration=k.duration,land=Math.max(0,age-duration);
  let mirror=k.direction>0;
  if(f<.18)return {frame:2,air:0,ground:true,mirror};
  if(f<.42)return {frame:3,air:Math.max(0,(f-.18)*.15),ground:true,mirror};
  if(f<.72)return {frame:4,air:1,ground:false,mirror};
  if(f<.98||land<.11)return {frame:5,air:1,ground:false,mirror};
  if(land<.44||impact<.52)return {frame:6,air:0,ground:true,mirror};
  return {frame:7,air:0,ground:true,mirror};
}
export const RUNUP_TIME=.40;
export function runupPose(t){
 const p=Math.max(0,Math.min(1,t/RUNUP_TIME));
 if(p<.26)return {frame:2,progress:p};
 if(p<.58)return {frame:3,progress:p};
 if(p<.93)return {frame:3,progress:p};
 return {frame:8,progress:p}; // a separate low contact pose
}
export function followPose(t,outcome=null){
 if(t<.08)return 8;
 if(t<.22)return 4;
 if(t<.38)return 5;
 if(t<.52)return 6;
 if(outcome==='goal'&&t>.65)return 7;
 return 6
}
