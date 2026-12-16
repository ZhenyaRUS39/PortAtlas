let pdfModule;
const positions=new Map();
function parseCSV(input){
 const header=input.split(/\r?\n/)[0],sep=[';',',','\t'].sort((a,b)=>header.split(b).length-header.split(a).length)[0];
 let rows=[],row=[],cell='',quote=false;
 for(let i=0;i<input.length;i++){
  const c=input[i];
  if(c==='"'){if(quote&&input[i+1]==='"'){cell+='"';i++}else quote=!quote}
  else if(!quote&&c===sep){row.push(cell);cell=''}
  else if(!quote&&(c==='\n'||c==='\r')){
   if(c==='\r'&&input[i+1]==='\n')i++;
   if(row.length||cell){row.push(cell);rows.push(row)}row=[];cell='';
  }else cell+=c;
 }
 if(row.length||cell)rows.push([...row,cell]);
 return rows;
}
function table(rows,limit){
 const head=rows.shift()||[],body=$('#paper');
 let currentRows=rows,page=0;
 body.innerHTML=`<div class="tableTop"><input id="inTable" type="search" placeholder="Search table"><small>${esc(limit)}</small><span></span><b id="pageStat"></b>${btn('left','ChevronLeft','','Previous')}${btn('right','ChevronRight','','Next')}</div><div class="scroll"><table><thead><tr>${head.map(x=>'<th>'+esc(x)+'</th>').join('')}</tr></thead><tbody></tbody></table></div>`;
 const scroll=body.querySelector('.scroll');
 function draw(fromBottom=false){
  $('#paper tbody').innerHTML=currentRows.slice(page*120,page*120+120).map(r=>'<tr>'+r.map(x=>'<td>'+esc(x)+'</td>').join('')+'</tr>').join('');
  $('#pageStat').textContent=count(currentRows.length)+' · '+(page+1)+' / '+Math.max(1,Math.ceil(currentRows.length/120));
  $('[data-a=left]').disabled=page===0;$('[data-a=right]').disabled=(page+1)*120>=currentRows.length;
  scroll.scrollTop=fromBottom?scroll.scrollHeight:0;
 }
 $('#inTable').oninput=ev=>{const val=tr(ev.target.value);currentRows=rows.filter(r=>r.some(x=>tr(String(x)).includes(val)));page=0;draw()};
 function change(step,fromBottom=false){
  const next=page+step;
  if(next<0||next*120>=currentRows.length)return;
  return swapView(body,()=>{page=next;draw(fromBottom)});
 }
 scroll.onwheel=pageWheel(scroll,step=>change(step,step<0));
 viewer.action=a=>{if(a==='left'||a==='right')return change(a==='left'?-1:1)};
 draw();
}
async function viewer(e){
 const isPDF=e.ext==='pdf',endpoint=resource('file',e.id);
 const pics=imageSet(),pic=pics.indexOf(e);
 const controls=`<div class="viewTools"><div id="pages"></div>
 <div>${btn('minus','Minus','','Zoom out')}<span id="pct"></span>${btn('plus','Plus','','Zoom in')}${btn('fit','Maximize','','Fit page')}${btn('width','Minimize','','Fit width')}${btn('rotate','RotateCw','','Rotate')}</div>
 <div>${btn('full','Expand','','Toggle sidebar')}</div></div>`;
 $('#content').innerHTML=`<div id="viewer">${e.image||isPDF?controls:''}<div id="paper" class="${e.image?'picture':isPDF?'pdf':'data'}"><div class="wait"></div></div><div class="viewFoot">${symbol(e)}<span>${esc(e.name)}</span><small>${esc(e.ext.toUpperCase())} · ${size(e.n)}</small></div></div>`;
 const paper=$('#paper'),note=warning(e.points[0]);
 if(note) $('.viewFoot').insertAdjacentHTML('beforeend',`<button data-a="locate" class="warn" title="${note}">${icon('CircleAlert',16)}${note}</button>`);
 let dead=false,job,doc,task,observer,turn=0,page=positions.get(e.id)||1,total=1,rotation=0,zoom=1,fit='page',img,drawTimer,textLayer;
 const cancel=new AbortController();
 let player;
 function failed(unsupported=false){
  if(dead)return;
  paper.className='error';
  paper.innerHTML=`${icon(unsupported?'File':'CircleAlert',42)}<h2>${esc(e.name)}</h2><p>${unsupported?'Use your desktop application to view this file.':'Preview unavailable. Check the archive folder or open the original.'}</p>${btn('open','ExternalLink','Open original','','primary')}`;
 }
 disposeViewer=()=>{
  dead=true;turn++;cancel.abort();observer?.disconnect();clearTimeout(drawTimer);
  task?.cancel();textLayer?.cancel();job?.destroy()?.catch(()=>{});viewer.action=null;
  document.removeEventListener('keydown',keys);
 };
 async function get(url,opts){
  const res=await fetch(url,{...opts,signal:cancel.signal});
  if(!res.ok)throw Error('Missing file');
  return res;
 }
 async function loadPDF(){
  pdfModule??=await import('/pdf.min.mjs');
  if(dead)return;
  pdfModule.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const options={cMapUrl:'/cmaps/',cMapPacked:true,standardFontDataUrl:'/standard_fonts/',wasmUrl:'/wasm/',iccUrl:'/iccs/',isEvalSupported:false};
  if(e.n>3145728){
   const chunk=262144;
   const block=async(a,b)=>new Uint8Array(await (await get(endpoint,{headers:{Range:`bytes=${a}-${b-1}`}})).arrayBuffer());
   const range=new pdfModule.PDFDataRangeTransport(e.n,await block(0,chunk));
   range.requestDataRange=(start,end)=>{
    (async()=>{
     for(let a=start;a<end;a+=4194304){
      const bytes=await block(a,Math.min(end,a+4194304));
      if(dead)return;range.onDataRange(a,bytes);
     }
    })().catch(()=>{if(!dead){job?.destroy();failed()}});
   };
   Object.assign(options,{range,rangeChunkSize:chunk,disableStream:true,disableAutoFetch:true});
  }else options.data=await (await get(endpoint)).arrayBuffer();
  if(dead)return;
  job=pdfModule.getDocument(options);doc=await job.promise;total=doc.numPages;
 }
 function pages(){
  const el=$('#pages');
  if(isPDF){
   el.innerHTML=btn('left','ChevronLeft','','Previous page')+`<input type="number" title="Page" min="1" max="${total}" value="${page}" id="pageNo"> / ${total}`+btn('right','ChevronRight','','Next page');
   $('#pageNo').onchange=ev=>{const n=Math.max(1,Math.min(total,Math.floor(+ev.target.value||1)));if(n!==page)changePage(n)};
   $('#pageNo').onkeydown=ev=>{if(ev.key==='Enter')ev.target.blur()};
  }else el.innerHTML=btn('left','ChevronLeft','','Previous image')+`${pic+1} / ${pics.length}`+btn('right','ChevronRight','','Next image');
  $('[data-a=left]').disabled=isPDF?page===1:pic===0;
  $('[data-a=right]').disabled=isPDF?page===total:pic===pics.length-1;
 }
 async function draw(nextPage=page,fromBottom=false){
  if(dead)return;
  const stamp=++turn;
  try {
   task?.cancel();textLayer?.cancel();
   const sheet=isPDF?await doc.getPage(nextPage):null;
   if(dead||stamp!==turn)return;
   const angle=((sheet?.rotate||0)+rotation)%360;
   const viewport=sheet?.getViewport({scale:1,rotation:angle});
   const iw=img?.naturalWidth||img?.width,ih=img?.naturalHeight||img?.height;
   const W=isPDF?viewport.width:(angle%180?ih:iw)||900;
   const H=isPDF?viewport.height:(angle%180?iw:ih)||650;
   if(fit)zoom=Math.max(.005,Math.min((paper.clientWidth-36)/W,fit==='page'?(paper.clientHeight-34)/H:Infinity,e.image&&fit==='page'?1:Infinity));
   const width=W*zoom,height=H*zoom;
   const wrap=document.createElement('div');wrap.className='sheet';wrap.style.width=width+'px';wrap.style.height=height+'px';
   function present(){
    if(dead||stamp!==turn)return;
    page=nextPage;
    if(isPDF)positions.set(e.id,page);
    pages();$('#pct').textContent=Math.round(zoom*100)+'%';
    paper.replaceChildren(wrap);paper.scrollTop=fromBottom?paper.scrollHeight:0;paper.scrollLeft=0;
   }
   if(isPDF){
    // Keep the previous sheet visible until the new canvas has been painted.
    const vp=sheet.getViewport({scale:zoom,rotation:angle}),cv=document.createElement('canvas');
    const dpi=Math.min(Math.max(1.45,devicePixelRatio),Math.sqrt(15000000/width/height),10000/Math.max(width,height));
    cv.width=Math.ceil(width*dpi);cv.height=Math.ceil(height*dpi);wrap.append(cv);
    task=sheet.render({canvasContext:cv.getContext('2d'),viewport:vp,transform:[dpi,0,0,dpi,0,0]});
    await task.promise;if(dead||stamp!==turn)return;
    if(nextPage!==page)await swapView(paper,present);else present();
    if(dead||stamp!==turn||!wrap.isConnected)return;
    const overlay=document.createElement('div');overlay.className='textLayer';
    overlay.style.setProperty('--scale-factor',zoom);overlay.style.setProperty('--total-scale-factor',zoom*sheet.userUnit);
    wrap.append(overlay);
    textLayer=new pdfModule.TextLayer({textContentSource:sheet.streamTextContent(),container:overlay,viewport:vp});
    textLayer.render().catch(()=>{});
   }else{
    img.style.width=(angle%180?height:width)+'px';img.style.height=(angle%180?width:height)+'px';
    img.style.transform=`translate(-50%,-50%) rotate(${angle}deg)`;wrap.append(img);
    present();
   }
  }catch(error){if(!dead&&stamp===turn){console.error(error);failed()}}
 }
 function changePage(n,fromBottom=false){
  if(n<1||n>total||n===page||dead)return;
  return draw(n,fromBottom);
 }
 function control(a){
  if(a==='full'){changeSide();return}
  if(a==='left'||a==='right'){
   const delta=a==='left'?-1:1;
   if(!isPDF){if(pics[pic+delta])navigateImage(pics[pic+delta]);return}
   return changePage(page+delta);
  }else if(a==='plus'||a==='minus'){fit=null;zoom=Math.max(.004,Math.min(isPDF?6:5,zoom*(a==='plus'?1.25:.8)))}
  else if(a==='fit'||a==='width')fit=a==='fit'?'page':'width';
  else if(a==='rotate')rotation=(rotation+90)%360;
  else return;
  draw();
 }
 function keys(ev){
  if(ev.target.matches('input')||ev.altKey||$('dialog[open]'))return;
  const a=({ArrowLeft:'left',ArrowRight:'right',PageUp:'left',PageDown:'right','+':'plus','-':'minus'})[ev.key];
  if(a){ev.preventDefault();control(a)}
 }
 try {
  if(!e.n){
   $('#viewer .viewTools')?.remove();
   paper.className='error';
   paper.innerHTML=`${icon('CircleAlert',36)}<h2>${esc(e.name)}</h2><p>${'The original file is empty (0 bytes).'}</p>`;
   return;
  }
  if(isPDF||e.image){
   if(isPDF)await loadPDF();
   else{
    if(e.ext==='gif'){
     const data=await (await get(endpoint)).arrayBuffer();
     if(dead)return;
     player=await gifPlayer(data,paper,cancel.signal);
     if(dead)return;
    }
    if(player)img=player.canvas;
    else{
     img=new Image();img.draggable=false;img.alt=e.name;
     await new Promise((ok,no)=>{img.onload=ok;img.onerror=no;img.src=endpoint});
    }
   }
   if(dead)return;
   viewer.action=control;document.addEventListener('keydown',keys);
   await draw();if(dead)return;
   const initialW=paper.clientWidth,initialH=paper.clientHeight;
   let prev=initialW+':'+initialH;
   observer=new ResizeObserver(()=>{const next=paper.clientWidth+':'+paper.clientHeight;if(prev!==next&&fit){clearTimeout(drawTimer);drawTimer=setTimeout(draw,120)}prev=next});observer.observe(paper);
   const wheelPage=pageWheel(paper,step=>changePage(page+step,step<0));
   paper.onwheel=ev=>{
    if(!ev.deltaY||dead)return;
    if(isPDF&&!ev.ctrlKey)return wheelPage(ev);
    ev.preventDefault();
    if(!img){control(ev.deltaY<0?'plus':'minus');return}
    const before=$('.sheet').getBoundingClientRect();
    const x=(ev.clientX-before.left)/before.width,y=(ev.clientY-before.top)/before.height;
    const factor=ev.deltaMode===0?1:ev.deltaMode===1?24:120;
    const scale=Math.exp(-Math.max(-180,Math.min(180,ev.deltaY*factor))*.002);
    const next=Math.max(.004,Math.min(5,zoom*scale));
    if(zoom===next)return;
    const ratio=next/zoom;zoom=next;fit=null;
    const sheet=$('.sheet');
    const w=before.width*ratio,h=before.height*ratio;
    sheet.style.width=w+'px';sheet.style.height=h+'px';
    img.style.width=(rotation%180?h:w)+'px';img.style.height=(rotation%180?w:h)+'px';
    const after=sheet.getBoundingClientRect();
    paper.scrollLeft+=after.left+after.width*x-ev.clientX;
    paper.scrollTop+=after.top+after.height*y-ev.clientY;
    $('#pct').textContent=Math.round(zoom*100)+'%';
   };
   if(img)paper.onpointerdown=ev=>{
    if(ev.button!==0)return;
    const x=ev.clientX,y=ev.clientY,left=paper.scrollLeft,top=paper.scrollTop;
    paper.setPointerCapture(ev.pointerId);
    let dragged=false;
    paper.onpointermove=v=>{
     if(Math.hypot(v.clientX-x,v.clientY-y)>4)dragged=true;
     paper.scrollLeft=left+x-v.clientX;paper.scrollTop=top+y-v.clientY;
    };
    paper.onpointerup=()=>{if(!dragged&&ev.target===img)player?.toggle()};
    paper.onlostpointercapture=()=>{paper.onpointermove=null;paper.onpointerup=null};
   };
  }else if(['txt','csv'].includes(e.ext)){
   const bytes=await (await get(endpoint)).arrayBuffer();
   let text=new TextDecoder().decode(bytes);
   if(text.includes('�'))text=new TextDecoder('windows-1252').decode(bytes);
   if(!dead){if(e.ext==='csv')table(parseCSV(text),'');else paper.innerHTML='<pre>'+esc(text)+'</pre>'}
  }else if(['docx','pptx','rtf','odt','zip','xlsx','ods'].includes(e.ext)){
   const data=await (await get(resource('preview',e.id))).json();if(dead)return;
   if(data.files)table([['File in archive','Size'],...data.files.map(([n,s])=>[n,size(s)])],data.total>2000?'2000 / '+data.total:'');
   else if(data.rows)table(data.rows,'Preview · up to 500 rows of the first sheet');
   else paper.innerHTML=`<pre><small>Document text</small>\n\n${esc(data.text)}</pre>`;
  }else failed(true);
 }catch(error){if(!dead){console.error(error);failed()}}
}
