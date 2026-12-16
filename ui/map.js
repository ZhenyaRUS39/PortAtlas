function coord(x,ns){
 const m=Math.round(Math.abs(x)*60);
 return Math.floor(m/60)+'°'+String(m%60).padStart(2,'0')+'′'+(ns?(x>=0?'N':'S'):(x>=0?'E':'W'));
}
const pointLabel=p=>[p.code,coord(p.lat,true)+'  '+coord(p.lon,false)].filter(Boolean).join('   ·   ');
// Place the round end of each label on an arc. Reserve the footprint of the
// zoom controls and fold the fan to one side near a map edge.
function portFanLayout(x,y,w,h,count,tools){
 const slots=[],sides=[];
 for(const dir of [-1,1]){
  const room=(dir<0?x:w-x)-12;
  if(room<210)continue;
  let top=35,bottom=h-35;
  if(tools&&tools.left<x+(dir>0?365:0)&&tools.right>x-(dir<0?365:0)){
   if(tools.top<h/2)top=tools.bottom+34;
   else bottom=tools.top-34;
  }
  const rows=Math.max(0,Math.min(6,1+Math.floor((bottom-top)/59)));
  if(rows)sides.push({dir,room,top,bottom,rows});
 }
 const capacity=sides.reduce((n,s)=>n+s.rows,0);
 let remaining=Math.min(count,capacity);
 for(const [i,s] of sides.entries()){
  const other=sides[i+1]?.rows||0;
  const n=Math.min(s.rows,Math.max(remaining-other,Math.ceil(remaining/2)));
  if(!n)continue;
  remaining-=n;
  const step=Math.min(106,340/Math.max(1,n-1),(s.bottom-s.top)/Math.max(1,n-1));
  const start=Math.max(s.top,Math.min(y-step*(n-1)/2,s.bottom-step*(n-1)));
  const radius=Math.max(58,Math.min(155,s.room-174));
  const width=Math.min(216,s.room-radius+23);
  for(let j=0;j<n;j++){
   const cy=Math.round(start+j*step);
   const inset=Math.min(1,Math.abs(cy-y)/180)**2*Math.min(62,radius-55);
   const cx=Math.round(x+s.dir*(radius-inset));
   slots.push({x:cx,y:cy,width,left:s.dir<0?cx+23-width:cx-23,west:s.dir<0});
  }
 }
 return {capacity,slots};
}
const chart=(()=>{
 const rad=Math.PI/180;
 const project=y=>Math.asinh(Math.tan(y*.8*rad))/(.8*rad);
 const inverse=y=>Math.atan(Math.sinh(y*.8*rad))/(.8*rad);
 let canvas,ctx,w,h,pan,hit=[],scale,cx=0,cy=0,z=1,selected=null,filtered,hover,frame,geo,fine,pending=false,fan=null;
 const X=lon=>(lon-cx)*scale+w/2,Y=y=>(cy-y)*scale+h/2;
 const lng=x=>cx+(x-w/2)/scale,lat=y=>cy-(y-h/2)/scale;
 const px=p=>X(p.lon),py=p=>Y(p.y);
 const region=(p)=>label(p.country);
 const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
 let flight=null;
 const targetZoom=()=>flight?.toZ??z;
 function decode(topo){
  const k=topo.transform.scale,d=topo.transform.translate;
  const arcs=topo.arcs.map(a=>{
   let x=0,y=0;
   return a.map(pair=>[(x+=pair[0])*k[0]+d[0],project((y+=pair[1])*k[1]+d[1])]);
  });
  function poly(rings){
   let path=new Path2D(),left=180,right=-180,top=-200,bottom=200;
   for(const ring of rings){
    const line=[];
    for(const id of ring){
     const a=arcs[id<0?~id:id];
     for(let i=0;i<a.length;i++){
      const [x,y]=a[id<0?a.length-i-1:i];
      left=Math.min(x,left);right=Math.max(x,right);top=Math.max(y,top);bottom=Math.min(y,bottom);
      line.push([x,y]);
     }
    }
    // Close fragments at the date line, without drawing across the map.
    const cut=line.findIndex(([x],i)=>i&&Math.abs(line[i-1][0]-x)>180);
    if(cut>0)line.push(...line.splice(0,cut));
    let segments=0,prev;
    for(const [x,y] of line){
     if(prev===undefined||Math.abs(x-prev)>180){
      if(segments)path.closePath();
      path.moveTo(x,y);segments++;
     }else path.lineTo(x,y);
     prev=x;
    }
    if(cut>0&&segments===1&&bottom<-80){
     path.lineTo(prev,project(-90));path.lineTo(line[0][0],project(-90));
    }
    path.closePath();
   }
   return {path,left,right,top,bottom};
  }
  const parse=g=>(g.type==='Polygon'?[g.arcs]:g.arcs).map(poly);
  return {land:topo.objects.land.geometries.flatMap(parse),countries:topo.objects.countries.geometries.filter(g=>g.arcs).flatMap(parse)};
 }
 async function loadMap(detail=false){
  if(detail)pending=true;
  const data=await fetch(detail?'/10m.json':'/50m.json').then(r=>r.json());
  if(detail)fine=decode(data);else geo=decode(data);
  schedule();
 }
 function update(){
  close();hideHover();selected=null;hit=[];flight=null;
  for(const p of points)p.y=project(p.lat);
  filtered=points;
 }
 function init(){
  canvas=$('#chart');ctx=canvas.getContext('2d');
  canvas.addEventListener('contextrestored',schedule);
  update();
  const ready=loadMap();
  new ResizeObserver(()=>{
   if(mode!=='map')return;
   if(fan&&(w!==canvas.clientWidth||h!==canvas.clientHeight))close();
   schedule();
  }).observe(canvas);
  canvas.onwheel=$('#portFan').onwheel=ev=>{
   ev.preventDefault();
   const rect=canvas.getBoundingClientRect();
   zoom(targetZoom()*Math.exp(-ev.deltaY*.0017),ev.clientX-rect.left,ev.clientY-rect.top);
  };
  canvas.onpointerdown=ev=>{
   if(ev.button!==0)return;
   flight=null;
   pan={x:ev.offsetX,y:ev.offsetY,cx,cy,drag:false};canvas.setPointerCapture(ev.pointerId);
  };
  canvas.onpointermove=ev=>{
   const x=ev.offsetX,y=ev.offsetY;
   if(pan&&Math.hypot(x-pan.x,y-pan.y)>4)pan.drag=true;
   if(pan?.drag){
    close();hideHover();canvas.style.cursor='grabbing';
    cx=pan.cx-(x-pan.x)/scale;cy=pan.cy+(y-pan.y)/scale;schedule();return;
   }
   const pos=$('#pos');
   if(pos)pos.textContent=coord(clamp(inverse(lat(y)),-90,90),true)+'   '+coord(clamp(lng(x),-180,180),false);
   const item=flight?null:find(x,y);
   canvas.style.cursor=item?'pointer':'grab';
   if(fan)return;
   if(item&&hover!==item){
    hover=item;const p=item.list[0],m=$('#hover');
    m.innerHTML=item.list.length===1?`<b>${esc(p.name)}</b> · ${esc(region(p))}<small>${pointLabel(p)}</small>`:`<b>Ports in group · ${item.list.length}</b><small>${esc(item.list.slice(0,3).map(p=>p.name).join(', '))}${item.list.length>3?'…':''}</small>`;
    m.hidden=false;m.style.left=clamp(item.x-m.offsetWidth/2,8,w-m.offsetWidth-8)+'px';m.style.top=(item.y<m.offsetHeight+32?item.y+25:item.y-23-m.offsetHeight)+'px';
   }else if(!item)hideHover();
  };
  canvas.onpointerleave=hideHover;
  canvas.onpointercancel=()=>{pan=null};
  canvas.onpointerup=ev=>{
   const last=pan;pan=null;if(!last||last.drag)return;
   const it=find(ev.offsetX,ev.offsetY);hideHover();
   if(!it){if(!close())zoom(z*1.7,ev.offsetX,ev.offsetY);return}
   if(it.list.length===1){selected=it.list[0];openPoint(selected)}
   else expand(it);
  };
  canvas.onkeydown=ev=>{
   if(ev.key==='+'||ev.key==='=')zoom(targetZoom()*1.5);
   else if(ev.key==='-')zoom(targetZoom()/1.5);
   else if(ev.key==='Home')reset();
   else if(ev.key.startsWith('Arrow')){
    flight=null;
    cx+=({'ArrowLeft':-1,'ArrowRight':1}[ev.key]||0)*70/scale;
    cy+=({'ArrowUp':1,'ArrowDown':-1}[ev.key]||0)*70/scale;close();schedule();
   }else return;ev.preventDefault();
  };
  return ready;
 }
 function resize(paint=false){
  w=canvas.clientWidth;h=canvas.clientHeight;if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio,2);
  // Changing the backing dimensions clears the canvas. Only do that in the
  // frame that paints the replacement, including while the sidebar slides.
  if(paint){
   if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
   if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
   ctx.setTransform(ratio,0,0,ratio,0,0);
  }
  scale=z*Math.min(w/373,h/219);
 }
 function zoom(next,x=w/2,y=h/2){
  close();hideHover();next=clamp(next,1,640);
  const nextScale=scale*next/z;
  if(next===1)moveTo(0,0,1,190);
  else moveTo(lng(x)-(x-w/2)/nextScale,lat(y)+(y-h/2)/nextScale,next,165);
 }
 function moveTo(x,y,toZ,duration=350){
  if(reducedMotion.matches||Math.abs(z-toZ)+Math.abs(cx-x)+Math.abs(cy-y)<.00001){
   flight=null;cx=x;cy=y;z=toZ;
  }else flight={x,y,toZ,fromX:cx,fromY:cy,fromZ:z,start:performance.now(),duration};
  schedule();
 }
 function advance(now){
  const f=flight;
  const ratio=clamp((now-f.start)/f.duration,0,1);
  const speed=1-(1-ratio)**3;
  z=f.fromZ*(f.toZ/f.fromZ)**speed;
  // Interpolate the centre in inverse scale to keep the point under the cursor fixed.
  const amount=Math.abs(f.fromZ-f.toZ)<.00001?speed:(1/f.fromZ-1/z)/(1/f.fromZ-1/f.toZ);
  cx=f.fromX+(f.x-f.fromX)*amount;
  cy=f.fromY+(f.y-f.fromY)*amount;
  if(ratio===1||mode!=='map'||reducedMotion.matches){cx=f.x;cy=f.y;z=f.toZ;flight=null}
 }
 function reset(){close();hideHover();selected=null;moveTo(0,0,1)}
 function hideHover(){hover=null;$('#hover').hidden=true}
 function close(){
  const popup=$('#popup'),layer=$('#portFan');
  const open=!!fan||!popup.hidden;
  popup.hidden=true;
  if(fan){
   const restoreFocus=layer.contains(document.activeElement)||document.activeElement.closest('.fanTools');
   fan=null;layer.hidden=true;layer.replaceChildren();
   if(mode==='map'){
    bar();schedule();
    if(restoreFocus)canvas.focus({preventScroll:true});
   }
  }
  return open;
 }
 function expand(group){
  $('#popup').hidden=true;
  const x=clamp(group.x,24,w-24),y=clamp(group.y,24,h-24);
  const list=[...group.list].sort((a,b)=>a.name.localeCompare(b.name,'en')||(a.code||'').localeCompare(b.code||''));
  const t=$('#chartTools');
  const tools={left:t.offsetLeft,right:t.offsetLeft+t.offsetWidth,top:t.offsetTop,bottom:t.offsetTop+t.offsetHeight};
  fan={x,y,list,tools,offset:0};
  fanPage(0);
  schedule();
 }
 function groupControls(){
  if(!fan)return '';
  const {list,offset,capacity}=fan,end=Math.min(offset+capacity,list.length);
  const page=list.length>capacity;
  const arrow=(name,ic,title,disabled)=>page?
   `<button data-a="${name}" title="${title}" aria-label="${title}"${disabled?' disabled':''}>${icon(ic)}</button>`:'';
  return `<div class="fanTools">
   ${arrow('groupPrev','ChevronLeft','Previous ports',!offset)}
   <span role="status">${page?`${offset+1}–${end} of `:''}${list.length} ports</span>
   ${arrow('groupNext','ChevronRight','Next ports',end===list.length)}
   ${btn('zoomGroup','ZoomIn',w<680?'':'Zoom to group','Zoom to group')}
   ${btn('close','X','','Close group (Esc)')}
  </div>`;
 }
 function fanPage(step){
  const {list,x,y,tools}=fan;
  const offset=fan.offset+step*(fan.capacity||0);
  if(offset<0||offset>=list.length)return;
  const {slots,capacity}=portFanLayout(x,y,w,h,list.length-offset,tools);
  fan.offset=offset;fan.capacity=capacity;
  const layer=$('#portFan');
  layer.innerHTML=`<button class="fanHub" data-a="close" title="Close group (Esc)" aria-label="Close group of ${list.length} ports" style="left:${x}px;top:${y}px">${list.length}</button>`+
   slots.map((s,i)=>{
    const p=list[offset+i],sub=[region(p),p.code].filter(Boolean).join(' · ');
    return `<div class="spoke" style="--delay:${i*12}ms">
     <svg aria-hidden="true"><line x1="${x}" y1="${y}" x2="${s.x}" y2="${s.y}" pathLength="1"/></svg>
     <button class="fanPort${s.west?' west':''}" data-a="point-${points.indexOf(p)}"
       style="left:${s.left}px;top:${s.y-23}px;width:${s.width}px"
       title="${esc(p.name)} · ${esc(sub)}" aria-label="${esc(p.name)}, ${esc(sub)}">
      <span class="fanPin">${icon('Anchor',19)}</span>
      <span class="fanLabel"><strong>${esc(p.name)}</strong>
       <small>${flag(p.country)}<span>${esc(region(p))}</span>${p.code?' · '+esc(p.code):''}</small></span>
     </button></div>`;
   }).join('');
  layer.hidden=false;
  bar();
  if(step){
   const next=$('.fanTools [data-a="'+(step>0?'groupNext':'groupPrev')+'"]');
   (next?.disabled?$('.fanPort'):next)?.focus({preventScroll:true});
  }else $('.fanHub').focus({preventScroll:true});
 }
 function find(x,y){return hit.find(c=>Math.hypot(c.x-x,c.y-y)<Math.max(10,c.r+3))}
 function schedule(){if(!frame)frame=requestAnimationFrame(now=>{
  frame=null;
  if(flight)advance(now);
  if(mode==='map'&&geo)draw();
  if(flight)schedule();
 })}
 function groups(){
  const cells=new Map(),res=[],step=z<2?48:z<8?42:z<45?34:24;
  for(const p of filtered){
   const x=px(p),y=py(p);if(x<-10||y<-10||x>w+10||y>h+10)continue;
   const u=Math.floor(x/step),v=Math.floor(y/step);
   let best,dist=step;
   for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
    const other=cells.get(i*10000+j);
    if(other)for(const g of other){
     const d=Math.hypot(x-g.x,y-g.y);
     if(d<dist){best=g;dist=d}
    }
   }
   if(!best){
    best={x,y,list:[],r:6};res.push(best);
    let list=cells.get(u*10000+v);
    if(!list)cells.set(u*10000+v,list=[]);
    list.push(best);
   }
   best.list.push(p);best.x+=(x-best.x)/best.list.length;best.y+=(y-best.y)/best.list.length;
  }
  return res;
 }
 function draw(){
  resize(true);if(!scale||!w||!h)return;
  const dx=Math.max(0,188-w/scale/2),dy=Math.max(0,130-h/scale/2);
  cx=clamp(cx,-dx,dx);cy=clamp(cy,-dy,Math.max(dy,12));
  if(z>4&&!flight&&!fine&&!pending)loadMap(true);
  const dataset=z>4&&fine?fine:geo;
  ctx.fillStyle='#cee8ed';ctx.fillRect(0,0,w,h);
  const step=z<2?30:z<4?15:z<12?5:z<25?2:z<60?1:z<120?.5:.2;
  ctx.strokeStyle='#b8dade';ctx.lineWidth=.85;ctx.beginPath();
  for(let i=-180;i<=180;i+=step){const x=X(i);if(x<0||x>w)continue;ctx.moveTo(x,0);ctx.lineTo(x,h)}
  for(let i=-90;i<=90;i+=step){const y=Y(project(i));if(y<0||y>h)continue;ctx.moveTo(0,y);ctx.lineTo(w,y)}
  ctx.stroke();
  if(dataset){
   ctx.save();ctx.translate(X(0),Y(0));ctx.scale(scale,-scale);ctx.lineJoin='round';
   const a=lng(-10),b=lng(w+10),c=lat(-10),d=lat(h+10);
   const visible=o=>o.left<b&&o.right>a&&o.top>d&&o.bottom<c&&((o.right-o.left)+(o.top-o.bottom))*scale>.85;
   const land=dataset.land.filter(visible);
   for(const [color,width] of [['#bfe1e6',12],['#b2d8de',5]]){
    ctx.strokeStyle=color;ctx.lineWidth=width/scale;
    for(const obj of land)ctx.stroke(obj.path);
   }
   ctx.fillStyle='#faf9f1';ctx.strokeStyle='#a5c1bb';ctx.lineWidth=.8/scale;
   for(const obj of land){ctx.fill(obj.path,'evenodd');ctx.stroke(obj.path)}
   ctx.strokeStyle='#c1cbbf';ctx.lineWidth=.66/scale;
   for(const obj of dataset.countries)if(visible(obj))ctx.stroke(obj.path);
   ctx.restore();
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  if(z<4&&scale>3.65){
   ctx.fillStyle='#508595';ctx.font='italic 15px Georgia';ctx.letterSpacing='1.3px';
   for(const [lon,y,en] of [[-139,5,'Pacific Ocean'],[-19,-27,'Atlantic'],[-19,-34,'Ocean'],[79,-31,'Indian Ocean'],[0,85,'Arctic Ocean']]){
    if(X(lon)>12&&X(lon)<w-12&&Y(project(y))>28)ctx.fillText(en,X(lon),Y(project(y)));
   }
   ctx.letterSpacing='0px';
  }
  hit=groups();
  ctx.save();
  if(fan)ctx.globalAlpha=.2;
  const circle=(x,y,r,fill)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()};
  for(const g of hit){
   const n=g.list.length,sel=g.list.includes(selected);
   const {x,y}=g,r=g.r=n===1?5:n<10?11:n<100?14:17;
   if(sel)circle(x,y,r+8,'#e66c3540');
   circle(x,y+1,r+2.7,'#13445428');circle(x,y,r+1.6,'#fff');
   circle(x,y,r,sel?'#de6229':n>99?'#113d56':n>9?'#056673':'#068777');
   if(n>1){
    ctx.font='600 12px "Segoe UI"';ctx.fillStyle='white';ctx.fillText(String(n),x,y-.3);
   }else circle(x,y,1.5,'white');
  }
  if(!fan&&(z>=6||filtered.length<18)){
   const boxes=hit.map(g=>[g.x-g.r-1,g.y-g.r-1,g.x+g.r+1,g.y+g.r+1]);
   ctx.font='600 12px "Segoe UI"';ctx.textAlign='left';
   for(const g of hit)if(g.list.length===1){
    const p=g.list[0],x=g.x+10,y=g.y,r=x+ctx.measureText(p.name).width;
    if(r>w-4||boxes.some(([l,a,b,c])=>l<r&&b>x&&a<y+8&&c>y-8))continue;
    ctx.lineWidth=3;ctx.strokeStyle='#ffffffed';ctx.strokeText(p.name,x,y);ctx.fillStyle='#14394d';ctx.fillText(p.name,x,y);boxes.push([x,y-8,r,y+8]);
   }
  }
  ctx.restore();
  if($('#zoomOut'))$('#zoomOut').disabled=z===1;
 }
 function framePoints(list){
  if(!list.length){reset();return}
  const xs=list.map(p=>p.lon),ys=list.map(p=>p.y);
  const left=Math.min(...xs),right=Math.max(...xs),top=Math.max(...ys),bottom=Math.min(...ys);
  const level=Math.min((w-120)/Math.max(right-left,.01),(h-130)/Math.max(top-bottom,.01))/Math.min(w/373,h/219);
  moveTo((left+right)/2,(top+bottom)/2,clamp(level,1,list.length===1?35:450));
 }
 function focus(e,p){
  close();hideHover();filtered=points;selected=p||null;
  if(p){
   framePoints([selected]);popup(selected);
  }else framePoints(e.area||[]);
 }
 function popup(p){
  const box=$('#popup');box.hidden=false;
  box.innerHTML=`<div class="popHead"><strong>${esc(p.name)}</strong>${btn('close','X','','Close')}</div>
   <div class="popInfo">${flag(p.country)} ${esc(region(p))}<p>${esc(pointLabel(p))}</p>${p.check?`<p class="warn">${warning(p)}<br>UN/LOCODE · ${coord(p.check.lat,true)} ${coord(p.check.lon,false)}</p>`:p.file?'':'<p>UN/LOCODE 2024-1</p>'}${btn('point-'+points.indexOf(p),'FileText','Port Info',p.name,'primary')}</div>`;
 }
 function filter(){
  close();hideHover();selected=null;
  if(!$('#q').value.trim()){filtered=points;reset();return}
  const ids=new Set(matches.filter(p=>p.lat!==null));
  filtered=Array.from(ids);framePoints(filtered);
 }
 function show(){
  resize();close();hideHover();
  if(!$('#q').value.trim())filtered=points;
  canvas.setAttribute('aria-label','Port map. Arrow keys pan, plus and minus zoom.');
  $('#chartTools').innerHTML=btn('zoomIn','Plus','','Zoom in')+btn('zoomOut','Minus','','Zoom out').replace('<button','<button id="zoomOut"')+btn('world','Earth','','World view');
  $('#chartInfo').innerHTML=`<span class="legend"><i></i> Port <b>8</b> Port cluster</span><span id="pos"></span><span>Natural Earth · Not for navigation</span>`;
  schedule();
 }
 function action(cmd,id){
  if(cmd==='zoomIn')zoom(targetZoom()*1.6);
  if(cmd==='zoomOut')zoom(targetZoom()/1.6);
  if(cmd==='world'){resetSearch();tree();filtered=points;reset()}
  if(cmd==='close')close();
  if(cmd==='zoomGroup'&&fan){framePoints(fan.list);close()}
  if(cmd==='groupPrev'&&fan)fanPage(-1);
  if(cmd==='groupNext'&&fan)fanPage(1);
  if(cmd==='point'){selected=points[id];openPoint(selected)}
 }
 return {init,update,show,action,close,focus,filter,groupControls};
})();
