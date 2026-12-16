'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const esc=s=>String(s??'').replace(/[<>"&']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=18)=>`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const btn=(a,ic,label='',tooltip=label,cls='')=>`<button data-a="${a}" title="${esc(tooltip)}" aria-label="${esc(tooltip)}" class="${cls}">${ic?icon(ic):''}${esc(label)}</button>`;
const get=(k,f)=>{try{return JSON.parse(localStorage[k])??f}catch{return f}};
const save=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const post=(cmd,opts={})=>window.chrome.webview.postMessage({cmd,...opts});
const norm=PortDirectory.normalize,tr=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'');
const count=n=>n.toLocaleString('en-US'),label=e=>e.title||e.name;
const flag=e=>e.iso?`<img class="flag" alt="" src="flags/${e.iso}.svg">`:icon('Folder');
const size=n=>n<1024?n+' B':n<1048576?Math.ceil(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const resource=(type,id)=>'/'+type+'/'+id+'?v='+version;
const warning=p=>p?.check?'PDF and UN/LOCODE positions differ by '+count(p.check.km)+' km':'';
const symbol=e=>e.dir?icon('Folder'):`<span class="type ${e.image?'img':esc(e.ext)}">${icon(e.image?'FileImage':e.sheet?'FileSpreadsheet':e.ext==='zip'?'Archive':'FileText')}</span>`;
let catalog,entries,points,ports,root='',version,valid=false;
let marks=new Set(),recent=[],expanded=new Set(),tab='all',matches=[],timer,limit=100;
let mode='map',port=null,item=null,gpage=0,undo=[],redo=[],disposeViewer=()=>{},revision=0,docQuery='';
const current=()=>item;
const sections=['00_Findaport DOCS','01_ISPS','02_World Atlas and UNLOCODE list'];
const views={map:['Map','Map'],info:['FileText','Port Info'],scheme:['DraftingCompass','Port Scheme'],pictures:['Camera','Pictures']};
const isGallery=()=>mode==='scheme'||mode==='pictures';
function index(data){
 catalog=PortDirectory.directory(data);
 ({entries,points,ports}=catalog);version=data.version;root=data.root;
 const previous=key=>get(key,[]).map(id=>typeof id==='number'?entries[id]?.path:id).filter(k=>catalog.byKey.has(k));
 marks=new Set(get('starPorts',previous('marks')).filter(k=>catalog.byKey.has(k)));
 recent=get('recentPorts',previous('recent')).filter(k=>catalog.byKey.has(k));
}
function search(){
 const words=$('#q').value.trim().split(/\s+/).map(norm).filter(Boolean);
 if(!words.length)return [];
 const score=p=>p.search.slice(0,2).some(v=>v===words.join(''))?0:p.search[0].startsWith(words[0])?1:2;
 return ports.filter(p=>words.every(w=>p.search.some(v=>v.includes(w)))).sort((a,b)=>score(a)-score(b)||a.name.localeCompare(b.name));
}
function star(p){const on=marks.has(p.key);return btn('star-'+p.id,'Star','',on?'Remove from favourites':'Add to favourites',on?'marked':'')}
function portRow(p,result=false){
 const sub=result?`<small>${esc(label(p.country))}</small>`:'';
 return `<div class="node portRow ${port===p?'selected':''} ${result?'result':''}" data-port="${p.id}">
 <button class="nodeMain" data-a="port-${p.id}" title="${esc([p.name,label(p.country),p.code].filter(Boolean).join(' · '))}">${result?flag(p.country):icon('Anchor',16)}
 <span class="name">${esc(p.name)}${sub}</span>${p.code?`<small class="portCode">${esc(p.code)}</small>`:p.duplicate?`<small class="portCode">${esc(p.scope.name)}</small>`:''}</button>${star(p)}</div>`;
}
function countryRow(c){
 const open=expanded.has(c.iso);
 return `<section class="countryGroup"><button class="country ${open?'expanded':''}" data-a="country-${c.id}" aria-expanded="${open}" title="${esc(label(c))}">
 ${icon(open?'ChevronDown':'ChevronRight',15)}${flag(c)}<span>${esc(label(c))}</span><small>${count(c.ports.length)}</small></button>`+
 (open?`<div class="branch" data-branch="${c.id}">${c.ports.map(p=>portRow(p)).join('')}</div>`:'')+'</section>';
}
function tree(reveal=false,reset=false){
 const el=$('#tree'),y=el.scrollTop,q=$('#q').value.trim();
 $('#tabs').innerHTML=[['all','ListTree','All'],['stars','Star','Favourites'],['recent','History','Recent']].map(([a,i,l])=>btn(a,i,l,l,!q&&tab===a?'active':'')).join('');
 if(q||tab!=='all'){
  const list=q?matches:(tab==='stars'?[...marks]:recent).map(key=>catalog.byKey.get(key)).filter(Boolean);
  const heading=q?'Matching ports':tab==='stars'?'Favourite ports':'Recent ports';
  const empty=q?'No matching ports. Try another name or code.':tab==='stars'?'Select the star beside a port to save it here.':'Recently opened ports will appear here.';
  el.innerHTML=`<div class="treeLabel">${heading}<span>${count(list.length)}</span></div>`+
    list.slice(0,limit).map(p=>portRow(p,true)).join('')+(list.length>limit?btn('more','Plus','Show more'):'')+(!list.length?`<p class="hint">${empty}</p>`:'');
 }else{
  const refs=sections.map(n=>catalog.references.find(x=>x.name===n)).filter(Boolean);
  el.innerHTML=`<div class="referenceLinks">${refs.map((e,i)=>btn('doc-'+e.id,['BookOpen','FileText','Earth'][i],label(e),label(e),mode==='docs'&&item?.country===e?'active':'')).join('')}</div>
  <div class="treeLabel">Countries and territories <span>${count(catalog.countries.length)}</span></div>`+catalog.countries.map(countryRow).join('');
 }
 el.scrollTop=reset?0:y;
 if(reveal&&port)el.querySelector(`[data-port="${port.id}"]`)?.scrollIntoView({block:'nearest'});
}
function header(){
 const buttons=port?['map','info','scheme','pictures']:['map'];
 $('#modes').innerHTML=buttons.map(a=>btn(a,...views[a],views[a][1],mode===a?'current':'')).join('');
 $('#modes .current')?.setAttribute('aria-current','page');
 $('#source').innerHTML=icon('FolderOpen')+`<span>Archive folder</span><i class="light ${valid?'on':''}"></i>`;
 $('#source').title=root||'Archive folder';$('#source').setAttribute('aria-label','Archive folder');
 $('#rescan').title='Rescan archive';$('#rescan').setAttribute('aria-label','Rescan archive');
 $('#rescan').innerHTML=icon('RefreshCw')+'<span>Rescan</span>';
 $('#q').placeholder='Country, port or UN/LOCODE';$('#glass').innerHTML=icon('Search');
 $('#status').innerHTML=icon('Anchor',16)+count(ports.length)+' ports<span></span>'+icon('MapPin',15)+count(points.length)+' on map';
}
function bar(){
 let title='',actions='';
 if(mode==='map'){
  title=icon('Earth',17)+'<strong>Port map</strong>';
  actions=chart.groupControls()||'<span class="subtle note">Select a port to open Port Info</span>';
 }else if(mode==='docs'){
  const line=item.country.iso?[catalog.references.find(e=>e.name===sections[0]),item].filter(Boolean):item.line;
  title=line.map(e=>e.dir?btn('doc-'+e.id,null,label(e),label(e),'crumb'):`<strong class="crumb">${esc(e.name)}</strong>`).join(icon('ChevronRight',14));
 }else if(port){
  title=flag(port.country)+`<span class="crumb">${esc(label(port.country))}</span>`+icon('ChevronRight',14)+`<strong class="crumb">${esc(port.name)}</strong>`+
   (port.code?`<span class="locode">${esc(port.code)}</span>`:'');
  actions=star(port)+(port.lat!==null?btn('locate','MapPin','','Locate port on map'):'');
  if(isGallery()&&item)actions=btn(mode,'LayoutGrid','',views[mode][1]) +actions;
 }
 if(isGallery()&&item?.image)actions+=btn('moveImage','ArrowUpRight','Move to '+(mode==='scheme'?'Pictures':'Port Scheme'));
 if(mode!=='map'&&item){
  actions+=btn('show','FolderOpen','','Show in Explorer');
  if(!item.dir)actions+=btn('open','ExternalLink','Open','Open in default app','primary');
 }
 $('#bar').innerHTML=btn('side',document.body.classList.contains('wide')?'PanelLeftOpen':'PanelLeftClose','','Navigation pane')+
 `<div class="history">${btn('undo','ArrowLeft','','Back')}${btn('redo','ArrowRight','','Forward')}</div><div class="trail">${title}</div><div class="actions">${actions}</div>`;
 $('[data-a=undo]').disabled=!undo.length;$('[data-a=redo]').disabled=!redo.length;
}
function library(){
 const docs=item.children.slice();
 const globalSearch=item.name===sections[0],prompt=globalSearch?'Search all archive files':'Find a document';
 if(globalSearch)docs.push(...catalog.references.filter(e=>!sections.includes(e.name)));
 docs.sort((a,b)=>Number(b.dir)-Number(a.dir)||a.name.localeCompare(b.name,'en',{numeric:true}));
 $('#content').innerHTML=`<div class="listing"><h1>${icon('BookOpen',23)}${esc(label(item))}</h1>
 <div class="docSearch">${icon('Search',16)}<input id="filterDocs" type="search" value="${esc(docQuery)}" placeholder="${prompt}" aria-label="${prompt}"></div><div id="docResults"></div></div>`;
 function show(){
  docQuery=$('#filterDocs').value;
  const words=docQuery.trim().split(/\s+/).map(norm).filter(Boolean);
  const list=words.length?entries.filter(e=>{
   if(e.dir||!globalSearch&&!e.line.includes(item))return false;
   const key=e.searchPath??=norm(e.path);
   return words.every(w=>key.includes(w));
  }):docs;
  const results=$('#docResults');
  results.innerHTML=list.length?'':'<p class="hint">No matching documents.</p>';
  let offset=0;
  function append(){
   results.querySelector('.moreDocs')?.remove();
   results.insertAdjacentHTML('beforeend',list.slice(offset,offset+100).map(e=>`<button class="document" data-a="doc-${e.id}" title="${esc(e.line.map(label).join(' / '))}">${symbol(e)}<span>${esc(label(e))}</span>${e.dir?icon('ChevronRight',16):`<small>${esc(e.ext.toUpperCase())} · ${size(e.n)}</small>`}</button>`).join(''));
   offset+=100;
   if(offset<list.length){
    const more=document.createElement('button');more.className='moreDocs';more.textContent='Show more';more.onclick=append;results.append(more);
   }
  }
  append();
 }
 $('#filterDocs').oninput=show;show();
}
function summary(){
 const p=port;
 $('#content').innerHTML=`<div class="summary">${icon('Anchor',38)}<h1>${esc(p.name)}</h1><p>${flag(p.country)} ${esc(label(p.country))}</p>
 ${p.lat!==null?`<strong>${esc(pointLabel(p))}</strong><p>UN/LOCODE 2024-1</p>`:''}
 <p>This archive has no detailed port card for ${esc(p.name)}.</p>
 ${p.lat!==null?btn('locate','MapPin','Show on map','Show on map','primary'):''}</div>`;
}
function resetSearch(){
 clearTimeout(timer);$('#q').value='';matches=[];limit=100;
}
function state(){return {mode,port,item,gpage,docQuery}}
function render(reveal=false){
 disposeViewer();disposeViewer=()=>{};viewer.action=null;
 const stamp=++revision;
 if(mode!=='map')chart.close();
 header();tree(reveal);bar();
 $('#map').hidden=mode!=='map';$('#content').hidden=mode==='map';
 $('#content').onwheel=null;$('#content').replaceChildren();$('#content').scrollTop=0;
 if(mode==='map'){chart.show();if($('#q').value.trim())chart.filter();return}
 if(mode==='docs'&&item.dir)return library();
 if(mode==='info'&&!item)return summary();
 if(isGallery()&&!item)return gallery(stamp);
 return viewer(item);
}
function go(next,track=true,after){
 const change=()=>{
  if(track){undo.push(state());redo=[];if(undo.length>90)undo.shift()}
  mode=next.mode;port=next.port||null;item=next.item||null;gpage=next.gpage||0;docQuery=next.docQuery||'';
  if(port)expanded.add(port.country.iso);
  const ready=render(true);after?.();return ready;
 };
 return swapView($('main'),change);
}
function openPoint(p){
 if(!p)return;
 if($('#q').value.trim()){tab='all';resetSearch()}
 recent=[p.key,...recent.filter(k=>k!==p.key)].slice(0,60);save('recentPorts',recent);
 return go({mode:'info',port:p,item:p.file});
}
function openCountry(c){
 const was=expanded.has(c.iso);
 if(was)expanded.delete(c.iso);else expanded.add(c.iso);
 tree();
 const row=$(`[data-a="country-${c.id}"]`);
 if(!was){
  row?.scrollIntoView({block:'start'});
  if(!reducedMotion.matches)$(`[data-branch="${c.id}"]`)?.animate([{opacity:.2,transform:'translateY(-6px)'},{opacity:1,transform:'none'}],{duration:180});
  if(mode==='map')chart.focus(c);
  else go({mode:'map'},true,()=>chart.focus(c));
 }
}
function showMedia(e){
 if(!isGallery()||!port.groups?.[mode].includes(e))return;
 return go({mode,port,item:e,gpage:Math.floor(port.groups[mode].indexOf(e)/24)});
}
function showDoc(e){
 if(!e||e.country.iso&&e.dir)return;
 return go({mode:'docs',item:e});
}
function imageSet(){
 return isGallery()?port.groups[mode].filter(e=>e.image):(item.parent?.children||[]).filter(e=>e.image);
}
function navigateImage(e){return isGallery()?showMedia(e):showDoc(e)}
function restoreIndex(data){
 const key=port?.key,oldPath=item?.path,oldRoot=root;
 disposeViewer();disposeViewer=()=>{};index(data);valid=true;
 port=oldRoot===root&&key?catalog.byKey.get(key)||null:null;
 item=oldRoot===root&&oldPath?entries.find(e=>e.path===oldPath)||null:null;
 if(mode==='docs'&&(!item||item.country.iso&&item.dir))mode='map';
 if(isGallery())item=null;
 if(mode==='info')item=port?.file||null;
 if(!port&&mode!=='docs'){mode='map';item=null}
 if(root!==oldRoot){expanded.clear();tab='all';resetSearch()}
 positions.clear();undo=[];redo=[];gpage=0;matches=search();chart.update();render(true);
}

function toast(text){
 $('#toast').hidden=false;$('#toast').textContent=text;
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,3900);
}
function settings(){
 $('#selectRoot').innerHTML=`<h2>${icon('FolderOpen',24)}Archive folder</h2><p>Choose the World Ports Info 2024 folder containing the countries and reference material. Files stay where they are.</p>
 <div class="path"><input required id="rootPath" value="${esc(root)}" aria-label="World Ports Info 2024">${btn('browse','FolderOpen','Browse')}</div>
 <div id="folderError">${valid?'':'Archive unavailable. Choose the folder location.'}</div>
 <footer>${btn('cancel',null,'Cancel')}<button type="submit" class="primary">Connect and rescan</button></footer>`;
 $$('#selectRoot button[data-a]').forEach(b=>b.type='button');
 $('#settings').toggleAttribute('data-initial',!document.documentElement.dataset.ready);
 $('#settings').showModal();
}
function changeSide(){$('aside').inert=document.body.classList.toggle('wide');bar()}
// Classify just the selected port, keeping large originals off the UI thread.
const corrections=get('mediaOverrides',{});
async function classify(e){
 if(corrections[e.path]==='pictures'||corrections[e.path]==='scheme')return corrections[e.path];
 if(e.ext==='pdf'||e.ext==='svg')return 'scheme';
 const named=PortDirectory.mediaKind(e.name);
 if(named)return named;
 if(e.ext==='gif')return 'scheme';
 try{
  const res=await fetch(resource(e.ext==='tiff'?'thumb':'file',e.id));
  if(!res.ok)throw Error('Image unavailable');
  const bmp=await createImageBitmap(await res.blob(),{resizeWidth:132,resizeHeight:110,resizeQuality:'pixelated'});
  try{
   const cv=document.createElement('canvas');cv.width=132;cv.height=110;
   const ctx=cv.getContext('2d');ctx.drawImage(bmp,0,0);
   return PortDirectory.detectImage(ctx.getImageData(0,0,132,110).data,132);
  }finally{bmp.close()}
 }catch{return 'pictures'}
}
function groupMedia(p){
 if(p.groups)return Promise.resolve(p.groups);
 if(p.pending)return p.pending;
 const activeVersion=version,items=p.media;
 let cursor=0;
 async function worker(){
  while(cursor<items.length&&activeVersion===version){
   const e=items[cursor++];
   e.kind=await classify(e);
  }
 }
 p.pending=Promise.all([worker(),worker()]).then(()=>{
  p.pending=null;
  return p.groups={scheme:items.filter(e=>e.kind==='scheme'),pictures:items.filter(e=>e.kind==='pictures')};
 });
 return p.pending;
}
async function previewChart(e,canvas){
 let task;
 try{
  pdfModule??=await import('/pdf.min.mjs');
  pdfModule.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
  const res=await fetch(resource('file',e.id));
  if(!res.ok||!canvas.isConnected)return;
  task=pdfModule.getDocument({data:await res.arrayBuffer(),isEvalSupported:false});
  const page=await (await task.promise).getPage(1);
  if(!canvas.isConnected)return;
  const vp=page.getViewport({scale:1});
  const viewport=page.getViewport({scale:Math.min(550/vp.width,345/vp.height)});
  canvas.width=viewport.width;canvas.height=viewport.height;
  await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 }catch{if(canvas.isConnected)canvas.replaceWith('PDF')}
 finally{await task?.destroy().catch(()=>{})}
}
async function gallery(stamp,fromBottom=false){
 const p=port,kind=mode,box=$('#content');
 if(!p.groups)box.innerHTML='<div class="loadingMedia"><div class="wait"></div>Loading '+esc(p.name)+'…</div>';
 const items=(await groupMedia(p))[kind];
 if(stamp!==revision)return;
 const pages=Math.ceil(items.length/24);
 gpage=Math.max(0,Math.min(gpage,pages-1));
 const visible=items.slice(gpage*24,gpage*24+24);
 const label=views[kind][1];
 box.innerHTML=`<div class="galleryHead"><strong>${label} · ${count(items.length)}</strong><span></span>${pages>1?btn('prev','ChevronLeft','','Previous page')+(gpage+1)+' / '+pages+btn('next','ChevronRight','','Next page'):''}</div>
 <div class="photos ${kind}">${visible.map(e=>`<button data-a="media-${e.id}" title="${esc(e.name)}">
 <div>${e.image?`<img loading="lazy" src="${resource(['svg','webp'].includes(e.ext)?'file':'thumb',e.id)}" alt="">`:`<canvas data-pdf="${e.id}"></canvas>`}</div>
 <strong>${esc(e.name)}</strong><small>${esc(e.ext.toUpperCase())} · ${size(e.n)}</small></button>`).join('')}</div>`+
 (!items.length?`<div class="summary">${icon(views[kind][0],38)}<h1>${esc(p.name)}</h1><p>No ${kind==='scheme'?'port schemes':'pictures'} available for this port.</p>${btn('info','FileText','Port Info')}</div>`:'');
 box.scrollTop=fromBottom?box.scrollHeight:0;
 if(pages>1){
  $('[data-a=prev]').disabled=!gpage;$('[data-a=next]').disabled=gpage===pages-1;
  box.onwheel??=pageWheel(box,step=>galleryPage(step,step<0));
 }
 // Do not hold the transition open while generating PDF thumbnails.
 previewCharts($$('.photos canvas'),stamp);
}
async function previewCharts(canvases,stamp){
 for(const canvas of canvases){
  if(stamp!==revision)break;
  await previewChart(entries[canvas.dataset.pdf],canvas);
 }
}
function galleryPage(step,fromBottom=false){
 if(!isGallery()||item||!port.groups)return;
 const next=gpage+step;
 if(next<0||next*24>=port.groups[mode].length)return;
 return swapView($('#content'),()=>{gpage=next;return gallery(++revision,fromBottom)});
}
function moveImage(){
 if(!port||!isGallery()||!item?.image)return;
 const other=mode==='pictures'?'scheme':'pictures';
 if(!port.groups[mode].includes(item))return;
 corrections[item.path]=other;save('mediaOverrides',corrections);
 item.kind=other;
 for(const type of [mode,other])port.groups[type]=port.media.filter(e=>e.kind===type);
 const moved=item;
 undo=undo.filter(s=>s.item!==moved);redo=[];
 item=null;render();toast('Moved to '+views[other][1]+' for this port.');
}
function action(a){
 const [cmd,arg]=a.split('-'),id=Number(arg);
 switch(cmd){
 case 'country':openCountry(entries[id]);break;
 case 'port':openPoint(ports[id]);break;
 case 'doc':showDoc(entries[id]);break;
 case 'media':showMedia(entries[id]);break;
 case 'moveImage':moveImage();break;
 case 'prev':case 'next':galleryPage(cmd==='next'?1:-1);break;
 case 'star':{
  const p=ports[id];if(!p)break;
  if(marks.has(p.key))marks.delete(p.key);else marks.add(p.key);
  save('starPorts',[...marks]);tree();bar();break;
 }
 case 'all':case 'recent':case 'stars':resetSearch();tab=cmd;tree(cmd==='all',true);if(mode==='map')chart.show();break;
 case 'more':limit+=100;tree();break;
 case 'undo':case 'redo':{
  const [from,to]=cmd==='undo'?[undo,redo]:[redo,undo];
  if(!from.length)break;
  to.push(state());go(from.pop(),false);break;
 }
 case 'map':case 'locate':{
  const p=port||(cmd==='locate'?item?.points[0]:null);resetSearch();tab='all';
  if(mode==='map'&&cmd==='map'){chart.action('world');break}
  go({mode:'map',port:p},true,()=>{if(p&&p.lat!==null)chart.focus(p.dir,p);else chart.action('world')});break;
 }
 case 'info':if(port&&mode!=='info')go({mode:'info',port,item:port.file});break;
 case 'scheme':case 'pictures':
  if(port&&(mode!==cmd||item))go({mode:cmd,port,gpage:mode===cmd?gpage:0});break;
 case 'side':changeSide();break;
 case 'show':case 'open':if(item)post(cmd,{id:String(item.id),version});break;
 case 'browse':post('browse');break;
 case 'cancel':$('#settings').close();break;
 default:if(mode==='map')chart.action(cmd,id);else viewer.action?.(cmd);
 }
}

async function start(data){
 localStorage.removeItem('language');localStorage.removeItem('mode');index(data);const geography=chart.init();
 let connected;
 const status=new Promise(resolve=>connected=resolve);
 document.addEventListener('click',ev=>{const b=ev.target.closest('button[data-a]');if(b)action(b.dataset.a)});
 $('#source').onclick=settings;
 scan.setup();
 $('#q').oninput=()=>{
  clearTimeout(timer);
  timer=setTimeout(()=>{matches=search();limit=90;tree(false,true);if(mode==='map')chart.filter()},135);
 };
 document.addEventListener('keydown',ev=>{
  if($('dialog[open]'))return;
  if(ev.ctrlKey&&ev.code==='KeyK'){ev.preventDefault();if(document.body.classList.contains('wide'))changeSide();$('#q').select();return}
  if(ev.target===$('#q')){
   if(ev.key==='Enter'){const e=search()[0];if(e)openPoint(e)}
   if(ev.key==='Escape'){ev.preventDefault();action('all')}
   return;
  }
  if(ev.target.matches('input,textarea'))return;
  if(ev.altKey&&ev.key==='ArrowLeft')action('undo');
  if(ev.altKey&&ev.key==='ArrowRight')action('redo');
  if(ev.key==='Escape'){
   if(mode==='map'&&chart.close())return;
   if(document.body.classList.contains('wide'))changeSide();else if(isGallery()&&item)action(mode);
  }
 });
 $('#split').onpointerdown=ev=>{
  const split=ev.currentTarget;split.setPointerCapture(ev.pointerId);
  split.onpointermove=v=>document.documentElement.style.setProperty('--side',Math.max(300,Math.min(innerWidth*.48,v.clientX))+'px');
  split.onlostpointercapture=()=>{split.onpointermove=null;save('width',getComputedStyle(document.documentElement).getPropertyValue('--side'))};
 };
 document.documentElement.style.setProperty('--side',get('width','338px'));
 window.chrome?.webview?.addEventListener('message',({data:d})=>{
  if(scan.message(d))return;
  if(d.root!==undefined){root=d.root;valid=d.valid;$('#source .light').classList.toggle('on',valid);if(!valid&&!$('#settings').open)settings();connected()}
  if(d.selected)$('#rootPath').value=d.selected;
  if(d.error)toast(d.error==='missing'?'File unavailable. Check the archive folder.':'Could not open. Check the default application for this type of file.');
 });
 render();if(window.chrome?.webview)post('init');
 await Promise.all([geography,document.fonts.ready,Promise.race([status,new Promise(ok=>setTimeout(ok,1800))])]);
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 document.documentElement.dataset.ready='true';
 if(window.chrome?.webview)post('ready');
}
window.addEventListener('DOMContentLoaded',()=>fetch('/catalog.json').then(r=>r.json()).then(start).catch(err=>{
 document.body.textContent=String(err);console.error(err);if(window.chrome?.webview)post('ready');
}));
