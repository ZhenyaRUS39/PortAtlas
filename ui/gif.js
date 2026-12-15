'use strict';
// Return null for single-frame diagrams and JPEGs stored with a GIF extension.
async function gifPlayer(buffer,paper,signal){
 const bytes=new Uint8Array(buffer);
 if(bytes[0]!==71||bytes[1]!==73||bytes[2]!==70)return null;
 const decoder=new ImageDecoder({type:'image/gif',data:bytes,preferAnimation:true});
 let clock,serial=0,position=0,duration=70,state='ready';
 const close=()=>{serial++;clearTimeout(clock);if(!decoder.closed)decoder.close()};
 signal.addEventListener('abort',close,{once:true});
 await decoder.tracks.ready;await decoder.completed;
 const total=decoder.tracks.selectedTrack?.frameCount;
 if(!total||total===1){close();return null}
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
 canvas.className='animated';canvas.dataset.count=total;
 const strip=document.createElement('div');
 strip.className='gifStrip';
 strip.innerHTML=`<button id="gifPlay" type="button" class="primary"></button><progress aria-label="GIF" max="${total}" value="1"></progress><span></span>`;
 const button=strip.querySelector('button'),bar=strip.querySelector('progress'),status=strip.querySelector('span');
 function label(){
  const playing=state==='playing',repeat=state==='ended';
  const text=playing?t('Пауза','Pause'):repeat?t('Повторить','Replay'):state==='paused'?t('Продолжить','Resume'):t('Воспроизвести','Play once');
  button.dataset.state=state;
  button.innerHTML=icon(playing?'Pause':repeat?'RotateCw':'Play',16)+text;
  canvas.title=text;
 }
 async function show(n,token){
  const {image}=await decoder.decode({frameIndex:n});
  try{
   if(signal.aborted||serial!==token)return false;
   if(canvas.width!==image.displayWidth||canvas.height!==image.displayHeight){
    canvas.width=image.displayWidth;canvas.height=image.displayHeight;
   }
   ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.drawImage(image,0,0);
   duration=image.duration>=20000?image.duration/1000:100;
   position=n;
   button.dataset.frame=String(n);
   status.textContent=(n+1)+' / '+total;
   bar.value=n+1;
   return true;
  }finally{image.close()}
 }
 async function step(n,token,deadline){
  try{
   if(serial!==token||signal.aborted)return;
   if(!await show(n,token))return;
   const next=Math.max(performance.now(),deadline+duration);
   clock=setTimeout(()=>{
    if(serial!==token)return;
    if(n===total-1){state='ended';label();return}
    step(n+1,token,next);
   },Math.max(0,next-performance.now()));
  }catch(err){
   if(signal.aborted||serial!==token)return;
   state='ended';label();toast(t('Не удалось прочитать кадр GIF.','Could not read a GIF frame.'));
  }
 }
 function toggle(){
  if(signal.aborted)return;
  clearTimeout(clock);serial++;
  if(state==='playing'){state='paused';label();return}
  const from=state==='paused'?position:0;
  state='playing';label();step(from,serial,performance.now());
 }
 if(!await show(0,serial))return null;
 button.onclick=toggle;label();
 paper.before(strip);
 return {canvas,toggle};
}
