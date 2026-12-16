'use strict';
// Crossfade just the panel that changes. A newer navigation supersedes any
// pending update, including a snapshot requested in the same frame.
const swapView=(()=>{
 let active;
 function finish(job){
  if(job!==active)return;
  job.target.style.viewTransitionName='';
  active=null;
 }
 return function swapView(target,update){
  if(active){active.transition.skipTransition();finish(active)}
  if(reducedMotion.matches||!document.startViewTransition||!target?.isConnected||
     !document.documentElement.dataset.ready||!target.clientWidth||!target.clientHeight)return update();
  const job=active={target};
  target.style.viewTransitionName='pane';
  job.transition=document.startViewTransition(async()=>{
   if(job!==active)return;
   const ready=update();
   // Let a fast preview finish without freezing the UI for large documents.
   if(ready?.then)await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,240))]);
  });
  job.transition.ready.catch(()=>{});
  job.transition.finished.then(()=>finish(job),()=>finish(job));
  return job.transition.updateCallbackDone;
 };
})();

// Use native scrolling until the reader reaches the edge in the requested
// direction. Small trackpad deltas accumulate, then wait for momentum to stop.
function pageWheel(area,turn){
 let last=-Infinity,lastTurn=-Infinity,direction=0,distance=0;
 return ev=>{
  if(!ev.deltaY||ev.ctrlKey||ev.metaKey||ev.altKey||ev.shiftKey||Math.abs(ev.deltaX)>Math.abs(ev.deltaY))return;
  const step=Math.sign(ev.deltaY);
  const gap=ev.timeStamp-last;
  last=ev.timeStamp;
  const amount=Math.abs(ev.deltaY)*(ev.deltaMode===1?40:ev.deltaMode===2?area.clientHeight:1);
  // Repeated wheel notches may follow each other without a long pause.
  const notch=gap>=50&&amount>=60&&ev.timeStamp-lastTurn>=180;
  if(step!==direction||gap>140||notch){distance=0;lastTurn=-Infinity}
  direction=step;
  const remaining=step<0?area.scrollTop:area.scrollHeight-area.clientHeight-area.scrollTop;
  if(remaining>1){distance=0;return}
  ev.preventDefault();
  if(lastTurn!==-Infinity)return;
  distance+=amount;
  if(distance>=36){lastTurn=ev.timeStamp;turn(step)}
 };
}
