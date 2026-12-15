'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const esc=s=>String(s??'').replace(/[<>"&']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=18)=>`<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
const btn=(a,ic,label='',tooltip=label,cls='')=>`<button data-a="${a}" title="${esc(tooltip)}" aria-label="${esc(tooltip)}" class="${cls}">${ic?icon(ic):''}${esc(label)}</button>`;
const get=(k,f)=>{try{return JSON.parse(localStorage[k])??f}catch{return f}};
const save=(k,v)=>localStorage[k]=JSON.stringify(v);
let lang=get('language',navigator.language.startsWith('ru')?'ru':'en'),mode=get('mode','map'),tab='all',selection=-1,root='',valid=false;
const t=(ru,en)=>lang==='ru'?ru:en, count=n=>n.toLocaleString(lang);
const post=(cmd,opts={})=>window.chrome.webview.postMessage({cmd,...opts});
const tr=(s)=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ё/g,'е');
const norm=s=>tr(s).replace(/[^\p{L}\d]/gu,'');
const latin=s=>norm(s).replace(/[а-я]/g,ch=>'a b v g d e zh z i y k l m n o p r s t u f kh ts ch sh shch  y  e yu ya'.split(' ')[ch.charCodeAt(0)-1072]);
const aliases={'St. Petersburg':'Санкт-Петербург Петербург Спб','St Petersburg':'Санкт-Петербург Петербург СПб','Archangel':'Архангельск','Novorossiysk':'Новороссийск','Ust-Luga':'Усть-Луга','Rotterdam':'Роттердам','Hamburg':'Гамбург','Antwerp':'Антверпен','Amsterdam':'Амстердам','London':'Лондон','Singapore':'Сингапур','Istanbul':'Стамбул','New York':'Нью-Йорк','Shanghai':'Шанхай','Piraeus':'Пирей','Gdansk':'Гданьск','Klaipeda':'Клайпеда','Tallinn':'Таллин','Riga':'Рига','Helsinki':'Хельсинки','Bremerhaven':'Бремерхафен','Dubai':'Дубай','Busan':'Пусан','Hong Kong':'Гонконг','Southampton':'Саутгемптон','Los Angeles':'Лос-Анджелес','Kiel':'Киль','Le Havre':'Гавр','Vysotsk':'Высоцк','Baltiysk':'Балтийск','Sochi':'Сочи','Tuapse':'Туапсе','Kavkaz':'Кавказ','Yeysk':'Ейск','Vostochny':'Восточный','Nakhodka':'Находка','Vyborg':'Выборг','Petropavlovsk':'Петропавловск-Камчатский'};
const dictionaries={ru:new Intl.DisplayNames(['ru'],{type:'region'}),en:new Intl.DisplayNames(['en'],{type:'region'})};
const special={'00_Findaport DOCS':['Документы Findaport','Findaport documents'],'01_ISPS':['Документы ISPS','ISPS documents'],'02_World Atlas and UNLOCODE list':['Атлас мира и UN/LOCODE','World atlas and UN/LOCODE'],'Inland navigation':['Внутренние водные пути','Inland navigation']};
const fileExt=e=>e.dir?'':esc(e.ext.toUpperCase());
const size=n=>n<1024?n+t(' Б',' B'):n<1048576?Math.ceil(n/1024)+t(' КБ',' KB'):(n/1048576).toFixed(1)+t(' МБ',' MB');
const entries=[],roots=[],points=[],expanded=new Set(),marks=new Set();
let recent=[],matches=[],limit=90,gpage=0,undo=[],redo=[],timer,disposeViewer=()=>{},version;
const resource=(type,id)=>'/'+type+'/'+id+'?v='+version;
const relative=e=>e?.line.map(x=>x.name).join('/').toLowerCase();
const persist=(key,ids)=>save(key,[...ids].map(id=>relative(entries[id])).filter(Boolean));
const warning=p=>p?.check?t('Координаты PDF и UN/LOCODE расходятся на '+count(p.check.km)+' км','PDF and UN/LOCODE positions differ by '+count(p.check.km)+' km'):'';
const dirOf=e=>e?.dir?e:e?.parent, current=()=>entries[selection], folder=()=>dirOf(current());
const label=e=>e.special?t(...special[e.name]):e.iso?dictionaries[lang].of(e.iso):e.name;
const path=e=>e?e.line.map(label).join(' / '):'';
const flag=e=>e.iso?`<img class="flag" alt="" src="flags/${e.iso}.svg">`:icon('Folder');
const extensions=['jpg','jpeg','png','gif','webp','tiff','svg'];
const symbol=e=>e.iso?flag(e):e.special?icon('BookOpen'):e.dir?icon(e.points.length?'Anchor':expanded.has(e.id)?'FolderOpen':'Folder'):`<span class="type ${e.image?'img':esc(e.ext)}">${icon(e.image?'FileImage':e.sheet?'FileSpreadsheet':e.ext==='zip'?'Archive':'FileText')}</span>`;
function index(data){
 version=data.version;root=data.root;
 entries.length=roots.length=points.length=0;
 for(const [id,[pid,name,n,tag]] of data.entries.entries()){
  const parent=entries[pid],dir=n===null,ext=dir?'':tag||(name.includes('.')?name.split('.').pop().toLowerCase():'');
  const e={id,name,n,parent,dir,ext,image:extensions.includes(ext),sheet:['csv','xlsx','ods','xls'].includes(ext),iso:!parent&&dir&&/^[A-Z]{2}$/.test(tag)?tag:null,special:Object.hasOwn(special,name)&&!parent&&dir,children:[],line:[...parent?.line||[]],points:[],total:0};
  e.line.push(e);e.country=e.line[0];
  if(parent)parent.children.push(e);else roots.push(e);
  if(!dir)for(const d of e.line)d.total++;
  entries.push(e);
 }
 for(const [dir,doc,name,code,lat,lon] of data.points){
  const e=entries[dir],p={dir:e,file:entries[doc],name,code,lat,lon,country:e.country};
  points.push(p);e.points.push(p);
  if(p.file)p.file.points.push(p);
  if(e.name==='FaP'&&e.parent)e.parent.points.push(p);
  for(const d of e.line)(d.area??=[]).push(p);
 }
 for(const [doc,lat,lon,km] of data.warnings)entries[doc].points[0].check={lat,lon,km};
 for(const e of entries){
  if(e.dir)e.children.sort((a,b)=>Number(b.dir)-Number(a.dir)||Number(b.points.length>0&&!b.dir)-Number(a.points.length>0&&!a.dir)||a.name.localeCompare(b.name,'en',{numeric:true}));
  e.key=norm([e.name,aliases[e.name],e.iso,e.iso?dictionaries.ru.of(e.iso):'',e.iso?dictionaries.en.of(e.iso):'',e.special?special[e.name].join(' '):'',...e.points.map(p=>p.code+p.name+(aliases[p.name]||''))].join(' '));
  e.keywords=e.line.map(d=>d.key);
 }
 const ids=new Map(entries.map(e=>[relative(e),e.id]));
 const restore=key=>get(key,[]).map(v=>ids.get(v)).filter(id=>entries[id]);
 marks.clear();for(const id of restore('marks'))marks.add(id);
 recent=restore('recent');
 persist('marks',marks);persist('recent',recent);
 return ids;
}
function search(){
 const words=$('#q').value.trim().split(/\s+/).filter(Boolean).map(s=>[norm(s),latin(s)]);
 if(!words.length)return [];
 const full=norm($('#q').value),en=latin($('#q').value);
 const rank=e=>[full,en].includes(norm(e.name))||e.points.some(p=>norm(p.code)===full)?0:e.key.startsWith(full)||e.key.startsWith(en)?1:words.every(pair=>pair.some(w=>e.key.includes(w)))?2:3;
 return entries.filter(e=>words.every(pair=>e.keywords.some(k=>pair.some(w=>w&&k.includes(w))))).sort((a,b)=>rank(a)-rank(b)||Number(b.dir)-Number(a.dir)||a.id-b.id);
}
function star(e){
 return btn('star-'+e.id,'Star','',marks.has(e.id)?t('Убрать из избранного','Remove from favourites'):t('В избранное','Add to favourites'),marks.has(e.id)?'marked':'');
}
function row(e,level=0,result=false){
 const open=expanded.has(e.id);
 return `<div class="node ${selection===e.id?'selected':''} ${result?'result':''}" style="--level:${level}">
 ${e.dir&&!result?btn('expand-'+e.id,open?'ChevronDown':'ChevronRight','',open?t('Свернуть','Collapse'):t('Развернуть','Expand'),'toggle'):'<span class="spacer"></span>'}
 <button data-a="select-${e.id}" class="nodeMain" title="${esc(path(e))}">${symbol(e)}<span class="name">${esc(label(e))}${result&&e.parent?`<small>${esc(path(e.parent))}</small>`:''}</span>
 ${e.dir?`<small class="qty" title="${t('Файлов','Files')}">${count(e.total)}</small>`:''}</button>${star(e)}</div>`+
 (!result&&open?`<div class="branch" data-branch="${e.id}">${e.children.map(c=>row(c,level+1)).join('')}</div>`:'');
}
function countries(){return roots.filter(x=>x.iso).sort((a,b)=>label(a).localeCompare(label(b),lang))}
const refs=()=>roots.filter(x=>!x.iso);
function tree(reveal=false,reset=false){
 const el=$('#tree'),scroll=el.scrollTop,query=$('#q').value.trim();
 $('#tabs').innerHTML=[['all','ListTree',t('Все','All')],['stars','Star',t('Избранное','Favourites')],['recent','History',t('Недавние','Recent')]].map(([a,i,l])=>btn(a,i,l,l,!query&&tab===a?'active':'')).join('');
 if(query||tab!=='all'){
  const list=query?matches:(tab==='stars'?[...marks]:recent).map(id=>entries[id]).filter(Boolean);
  el.innerHTML=`<div class="treeLabel">${query?t('Найдено','Results'):tab==='stars'?t('Избранное','Favourites'):t('Недавние','Recent')} <span>${count(list.length)}</span></div>`+
    list.slice(0,limit).map(e=>row(e,0,true)).join('')+(limit<list.length?btn('more','Plus',t('Показать ещё','Show more')):'')+
    (!list.length?`<p class="hint">${query?t('Ничего не найдено. Проверьте название или код порта.','No results. Check the name or port code.'):tab==='stars'?t('Нажмите звезду рядом с файлом или папкой.','Click the star next to a file or folder.'):t('Здесь появятся открытые файлы.','Files you open will appear here.')}</p>`:'');
 }else{
  el.innerHTML=`<button class="refs" data-a="refs">${icon('BookOpen')}${t('Справочники','Reference library')}${icon(expanded.has(-1)?'ChevronDown':'ChevronRight',15)}</button>`+
   (expanded.has(-1)?`<div class="branch" data-branch="-1">${refs().map(e=>row(e)).join('')}</div>`:'')+`<div class="treeLabel">${t('Страны и территории','Countries and territories')}<span>${countries().length}</span></div>`+countries().map(e=>row(e)).join('');
 }
 el.scrollTop=reset?0:scroll;
 if(reveal)el.querySelector('.selected')?.scrollIntoView({block:'center'});
}
function header(){
 document.documentElement.lang=lang;
 $('#modes').innerHTML=[['map','Map',t('Карта','Map')],['files','FolderTree',t('Папки','Folders')],['gallery','Images',t('Галерея','Gallery')]].map(([a,i,l])=>btn(a,i,l,l,mode===a?'current':'')).join('');
 $('#lang').innerHTML=['ru','en'].map(l=>btn(l,null,l.toUpperCase(),l==='ru'?'Русский':'English',l===lang?'active':'')).join('');
 $('#source').innerHTML=icon('FolderOpen')+`<span>${t('Папка архива','Archive folder')}</span><i class="light ${valid?'on':''}"></i>`;
 $('#source').title=root;
 const scanLabel=t('Пересканировать архив','Rescan archive');
 $('#rescan').title=scanLabel;
 $('#rescan').setAttribute('aria-label',scanLabel);
 $('#rescan').innerHTML=icon('RefreshCw')+'<span>'+t('Пересканировать','Rescan')+'</span>';
 $('#q').placeholder=t('Страна, порт, файл или код','Country, port, file or code');
 $('#glass').innerHTML=icon('Search');
 $('#status').innerHTML=icon('Anchor',16)+count(points.length)+t(' точек',' locations')+'<span></span>'+icon('FileText',15)+count(entries.length-entries.filter(e=>e.dir).length)+t(' файлов',' files');
}
function bar(){
 const e=current(),crumbs=[`<button data-a="home" title="${t('Весь архив','Archive root')}">${icon('House',17)}</button>`];
 if(mode!=='map'&&e)for(const d of (mode==='gallery'?dirOf(e):e).line)crumbs.push(`<button class="crumb" data-a="crumb-${d.id}" title="${esc(label(d))}">${esc(label(d))}</button>`);
 const title=mode==='map'?t('Карта портов','Port map'):mode==='gallery'?t('Все изображения','All images'):t('Весь архив','Entire archive');
 $('#bar').innerHTML=btn('side',document.body.classList.contains('wide')?'PanelLeftOpen':'PanelLeftClose','',t('Панель навигации','Navigation pane'))+
 `<div class="history">${btn('undo','ArrowLeft','',t('Назад','Back'))}${btn('redo','ArrowRight','',t('Вперёд','Forward'))}</div><div class="trail">${mode==='map'?icon('Earth',17)+`<strong>${title}</strong>`:crumbs.join(icon('ChevronRight',14))+(crumbs.length===1?`<strong>${title}</strong>`:'')}</div>`+
 (mode==='map'?`<span class="subtle note">${t('Выберите точку, чтобы открыть порт','Select a marker to open a port')}</span>`:e?`<div class="actions">${star(e)}${(e.area||dirOf(e)?.area)&&!e.special?btn('locate','MapPin','',t('Показать на карте','Show on map')):''}${btn('show','FolderOpen','',t('Показать в Проводнике','Show in Explorer'))}${!e.dir?btn('open','ExternalLink',t('Открыть','Open'),t('Открыть во внешней программе','Open in default app'),'primary'):''}</div>`:'');
 $('[data-a=undo]').disabled=!undo.length;$('[data-a=redo]').disabled=!redo.length;
}
function listing(){
 const e=folder();
 const list=(items)=>items.map(c=>`<div class="fileRow ${c.dir?'directory':''}"><button data-a="select-${c.id}">${symbol(c)}<span>${esc(label(c))}</span>${c.dir?`<small>${count(c.total)}</small>${icon('ChevronRight',16)}`:`<small>${fileExt(c)}</small><small>${size(c.n)}</small>`}</button>${star(c)}</div>`).join('');
 $('#content').innerHTML=`<div class="listing">${e?`<h1>${symbol(e)}${esc(label(e))}</h1>${e.points[0]?`<p class="meta">${esc(pointLabel(e.points[0]))}</p>`:''}${list(e.children)||t('В этой папке нет файлов.','This folder is empty.')}`:`<h1>${t('Справочники','Reference library')}</h1><div class="links">${list(refs())}</div><h1>${t('Страны и территории','Countries and territories')}</h1><div class="links">${list(countries())}</div>`} </div>`;
}
function gallery(){
 const e=folder(),items=entries.filter(d=>d.image&&(!e||d.line.includes(e))),pages=Math.ceil(items.length/24);
 gpage=Math.max(0,Math.min(pages-1,gpage));
 $('#content').innerHTML=`<div class="galleryHead"><strong>${t('Изображения','Images')} · ${count(items.length)}</strong>${e?btn('home','Images',t('Все изображения','All images')):''}<span></span>${pages>1?btn('prev','ChevronLeft','',t('Назад','Previous'))+`${gpage+1} / ${pages}`+btn('next','ChevronRight','',t('Далее','Next')):''}</div>
 <div class="photos">${items.slice(gpage*24,gpage*24+24).map(d=>`<button data-a="select-${d.id}" title="${esc(path(d))}"><div>${d.n?`<img loading="lazy" src="${resource(['svg','webp'].includes(d.ext)?'file':'thumb',d.id)}" alt="${esc(d.name)}">`:t('Пустой файл','Empty file')}</div><strong>${esc(d.name)}</strong><small>${esc(path(d.parent))}</small></button>`).join('')}</div>
 ${!items.length?`<p class="hint">${t('В этой папке нет изображений.','There are no images in this folder.')}</p>`:''}`;
 if(pages>1){$('[data-a=prev]').disabled=!gpage;$('[data-a=next]').disabled=gpage+1===pages}
}
function render(reveal=false){
 disposeViewer();disposeViewer=()=>{};
 let loading;
 header();tree(reveal);bar();
 $('#map').hidden=mode!=='map';$('#content').hidden=mode==='map';
 $('#content').replaceChildren();$('#content').scrollTop=0;
 if(mode==='map')chart.show();
 else if(mode==='gallery')gallery();
 else if(!current()||current().dir)listing();
 else loading=viewer(current());
 save('mode',mode);
 return loading;
}
function remember(){undo.push([mode,selection,gpage]);redo=[];if(undo.length>90)undo.shift()}
function expose(e){
 if(!e)return;
 for(const d of e.line)if(d.dir)expanded.add(d.id);
 if(!e.country.iso)expanded.add(-1);
}
function resetSearch(){
 $('#q').value='';matches=[];limit=90;clearTimeout(timer);
}
function goto(id,newMode='files',track=true,focus=false,after){
 const change=()=>{
 if(track)remember();
 selection=id;mode=newMode;
 if(track)gpage=0;
 const e=current();
 if(e){
  expose(e);
  if(!e.dir&&mode==='files'){recent=[id,...recent.filter(j=>j!==id)].slice(0,60);persist('recent',recent)}
 }
 if(focus){resetSearch();tab='all'}
 const loaded=render(true);
 after?.();
 return loaded;
 };
 return (mode!==newMode||mode==='files'&&selection!==id)?ash.swap($('main'),change):change();
}
function openPoint(p){
 goto((p.file||p.dir).id,'files',true,true);
}
function toggle(id){
 const closing=expanded.has(id);
 if(closing)expanded.delete(id);
 else {expanded.add(id);tree()}
 const group=$(`[data-branch="${id}"]`);
 if(!group||reducedMotion.matches){if(closing)tree();return}
 const height=Math.min(group.scrollHeight,$('#tree').clientHeight);
 const frames=[{height:'0px',opacity:.1},{height:height+'px',opacity:1}];
 const motion=group.animate(closing?frames.reverse():frames,{duration:closing?135:180,easing:'cubic-bezier(.2,.75,.25,1)'});
 if(closing)motion.onfinish=()=>{if(group.isConnected)tree()};
}
function choose(id){
 let e=entries[id];
 if(e.dir&&mode==='gallery'){goto(id,'gallery');return}
 if(e.dir&&mode==='map'&&e.area){
  goto(id,'map',true,true);chart.focus(e);return;
 }
 if(e.dir&&e.points.length===1&&e.points[0].file&&!e.iso)e=e.points[0].file;
 goto(e.id,'files',true,true);
}
function toast(text){
 $('#toast').hidden=false;$('#toast').textContent=text;
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').hidden=true,3900);
}
function settings(){
 $('#selectRoot').innerHTML=`<h2>${icon('FolderOpen',24)}${t('Папка архива','Archive folder')}</h2><p>${t('Укажите папку World Ports Info 2024 со странами и справочниками. Файлы останутся на своём месте.','Choose the World Ports Info 2024 folder containing the countries and reference material. Files stay where they are.')}</p>
 <div class="path"><input required id="rootPath" value="${esc(root)}" aria-label="World Ports Info 2024">${btn('browse','FolderOpen',t('Обзор','Browse'))}</div>
 <div id="folderError">${valid?'':t('Папка не подключена. Выберите путь к архиву.','Archive unavailable. Choose the folder location.')}</div>
 <footer>${btn('cancel',null,t('Отмена','Cancel'))}<button type="submit" class="primary">${t('Подключить и пересканировать','Connect and rescan')}</button></footer>`;
 $$('#selectRoot button[data-a]').forEach(b=>b.type='button');
 $('#settings').showModal();
}
function changeSide(){$('aside').inert=document.body.classList.toggle('wide');bar()}
function action(a){
 const [cmd,arg]=a.split('-'),id=Number(arg),e=current();
 switch(cmd){
 case 'ru':case 'en':if(lang!==cmd){
  lang=cmd;save('language',lang);
  if(mode==='map'){header();tree();bar();chart.show(true)}
  else render(true);
 }break;
 case 'refs':toggle(-1);break;
 case 'expand':toggle(id);break;
 case 'select':choose(id);break;
 case 'crumb':goto(id,mode,true,true);break;
 case 'home':goto(-1,mode,true,true);break;
 case 'prev':case 'next':ash.swap($('#content'),()=>{gpage+=cmd==='next'?1:-1;gallery();$('#content').scrollTop=0});break;
 case 'star':if(marks.has(id))marks.delete(id);else marks.add(id);persist('marks',marks);tree();bar();if(mode==='files'&&(!e||e.dir))listing();break;
 case 'all':case 'recent':case 'stars':resetSearch();tab=cmd;tree(cmd==='all',true);if(mode==='map')chart.show();break;
 case 'more':limit+=100;tree();break;
 case 'undo':case 'redo':{
  const [from,to]=cmd==='undo'?[undo,redo]:[redo,undo];if(!from.length)break;
  to.push([mode,selection,gpage]);let [m,i,g]=from.pop();gpage=g;goto(i,m,false,true);break;
 }
 case 'map':case 'files':case 'gallery':case 'locate':
  if(mode===cmd)break;
  goto(cmd==='gallery'?folder()?.id??-1:selection,cmd==='locate'?'map':cmd,true,true,()=>{
   if(mode==='map'&&folder()?.area)chart.focus(folder(),e?.points[0]);
  });break;
 case 'side':changeSide();break;
 case 'show':case 'open':post(cmd,{id:String(e.id),version});break;
 case 'browse':post('browse');break;
 case 'cancel':$('#settings').close();break;
 default:if(mode==='map')chart.action(cmd,id);else if(mode==='files')viewer.action?.(cmd);
 }
}
async function start(data){
 index(data);const geography=chart.init();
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
   if(ev.key==='Enter'){const e=search()[0];if(e)choose(e.id)}
   if(ev.key==='Escape'){ev.preventDefault();action('all')}
   return;
  }
  if(ev.target.matches('input,textarea'))return;
  if(ev.altKey&&ev.key==='ArrowLeft')action('undo');
  if(ev.altKey&&ev.key==='ArrowRight')action('redo');
  if(ev.key==='Escape'){if(mode==='map')chart.close();else if(document.body.classList.contains('wide'))changeSide()}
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
  if(d.error)toast(d.error==='missing'?t('Файл недоступен. Проверьте путь к архиву.','File unavailable. Check the archive folder.'):t('Не удалось открыть. Проверьте приложение для этого типа файлов.','Could not open. Check the default application for this type of file.'));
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
