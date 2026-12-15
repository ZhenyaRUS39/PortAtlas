'use strict';
// Chromium keeps a snapshot of the old pane and a live view of its replacement.
// The same broken edge drives the masks and the release time of each flake.
const ash=(()=>{
 let active,grain;
 const duration=720,half=400;
 const clamp=x=>Math.min(1,Math.max(0,x));
 const noise=(x,y)=>.067*Math.sin(11*y+5*x)+.043*Math.sin(27*y-12*x)+.028*Math.sin(57*y+31*x)+.016*Math.sin(110*y-26*x);
 function mask(){
  if(grain)return;
  const tex=document.createElement('canvas');
  tex.width=1440;tex.height=420;
  const ctx=tex.getContext('2d'),im=ctx.createImageData(tex.width,tex.height);
  for(let row=0;row<tex.height;row++){
   const y=row/tex.height;
   for(let col=0;col<tex.width;col++){
    const x=col/tex.width*2.42;
    const edge=1.21+noise(x,y)+(Math.random()-.5)*.10;
    im.data[4*(row*tex.width+col)+3]=255*clamp(.5+(edge-x)*85);
   }
  }
  ctx.putImageData(im,0,0);
  grain='url("'+tex.toDataURL()+'")';
  document.documentElement.style.setProperty('--ash-mask',grain);
 }
 function palette(target,rect){
  const tile=document.createElement('canvas');
  tile.width=112;tile.height=66;
  const ctx=tile.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle='#d1dbe2';ctx.fillRect(0,0,112,66);
  const sx=112/rect.width,sy=66/rect.height;
  try{
   for(const el of target.querySelectorAll('canvas,img,.fileRow button,.listing h1,td,th,pre')){
    const r=el.getBoundingClientRect();
    if(!r.width||r.bottom<rect.top||r.top>rect.bottom)continue;
    const x=(r.left-rect.left)*sx,y=(r.top-rect.top)*sy;
    if(el.matches('img,canvas')){
     if(el.tagName==='IMG'&&!el.naturalWidth)continue;
     ctx.drawImage(el,x,y,r.width*sx,r.height*sy);
    }else{
     ctx.fillStyle='#597582';ctx.fillRect(x,y+1,r.width*sx*.60,1.2);
    }
   }
   return ctx.getImageData(0,0,112,66).data;
  }catch{return null}
 }
 function swarm(target,box,canvas){
  const w=canvas.width,h=canvas.height;
  const density=Math.min(8500,Math.max(2500,w*h/165));
  const pixels=palette(target,box);
  const dust=[];
  for(let i=0;i<density;i++){
   const u=Math.random(),v=Math.random(),k=4*(Math.floor(v*66)*112+Math.floor(u*112));
   const offset=noise(1.21,v)+(Math.random()-.5)*.10;
   const color=pixels&&Math.random()<.6?`rgb(${pixels[k]},${pixels[k+1]},${pixels[k+2]})`:
    ['#203849','#c4b7a4','#819aaa','#f6e8d1','#658289','#3a5965'][i%6];
   const flow=Math.sin(v*18+u*5);
   dust.push({x:u*w,y:v*h,birth:half*(1.21+offset-u)/1.42,
    dx:w*(.02+Math.random()*.135),dy:h*(.13*flow-.16*Math.random()),
    phase:Math.random()*Math.PI*2,r:.6+Math.pow(Math.random(),3)*4,life:120+Math.random()*185,color});
  }
  return dust;
 }
 function animate(job){
  const {canvas,target,box,dust}=job;
  const ctx=canvas.getContext('2d');
  const colors=palette(target,box);
  const start=performance.now();
  function frame(now){
   if(active!==job)return;
   const t=now-start;
   ctx.clearRect(0,0,canvas.width,canvas.height);
   const incoming=t>duration*.5,age=incoming?duration-t:t;
   for(const p of dust){
    const f=(age-p.birth)/p.life;
    if(f<0||f>1)continue;
    const bend=Math.sin(p.phase+5*f),turn=p.phase+7*f;
    const x=p.x-p.dx*f+16*f*bend,y=p.y+p.dy*f+16*f*Math.cos(turn);
    const r=p.r*(1-.70*f),dx=r*Math.cos(turn),dy=r*Math.sin(turn);
    ctx.globalAlpha=Math.min(1,12*f)*(1-f*f)*.94;
    ctx.fillStyle=p.color;
    if(r<1.35)ctx.fillRect(x,y,r+.45,r+.45);
    else{
     ctx.beginPath();
     ctx.moveTo(x-dx,y-dy);ctx.lineTo(x+dy*.8,y-dx*.8);
     ctx.lineTo(x+dx*1.3,y+dy);ctx.lineTo(x-dy*.41,y+dx*.41);
     ctx.closePath();ctx.fill();
    }
   }
   if(t<duration)job.frame=requestAnimationFrame(frame);
  }
  if(colors)for(let i=0;i<dust.length;i+=4){
   const p=dust[i],k=4*(Math.floor(p.y/canvas.height*66)*112+Math.floor(p.x/canvas.width*112));
   p.color=`rgb(${colors[k]},${colors[k+1]},${colors[k+2]})`;
  }
  job.frame=requestAnimationFrame(frame);
 }
 function cleanup(job){
  if(active!==job)return;
  cancelAnimationFrame(job.frame);job.canvas.hidden=true;
  job.canvas.width=job.canvas.height=1;
  job.target.style.viewTransitionName='';
  active=null;
 }
 reducedMotion.addEventListener('change',()=>{
  if(!active||!reducedMotion.matches)return;
  active.vt.skipTransition();
  if(active.started)cleanup(active);
 });
 function swap(target,apply){
  if(active){active.vt.skipTransition();cleanup(active)}
  if(!document.startViewTransition||reducedMotion.matches||!target?.isConnected||!document.documentElement.dataset.ready)return apply();
  const box=target.getBoundingClientRect();
  if(!box.width||!box.height)return apply();
  mask();
  const canvas=$('#ash');
  canvas.width=Math.min(1500,Math.round(box.width));canvas.height=Math.min(960,Math.round(box.height));
  Object.assign(canvas.style,{left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px'});
  const job={canvas,target,box,dust:swarm(target,box,canvas)};
  target.style.viewTransitionName='stagefx';
  canvas.hidden=false;
  active=job;
  job.vt=document.startViewTransition(async()=>{
   if(active!==job)return;
   job.started=true;
   const loading=apply();
   if(loading?.then)await Promise.race([loading,new Promise(ok=>setTimeout(ok,450))]);
  });
  job.vt.ready.then(()=>{if(active===job)animate(job)},()=>cleanup(job));
  job.vt.finished.then(()=>cleanup(job),()=>cleanup(job));
  return job.vt.updateCallbackDone;
 }
 return {swap};
})();
