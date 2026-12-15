'use strict';
// Folder IDs describe storage. A port is identified by its own card or location,
// even where several terminals share a directory or the card is in a subfolder.
const PortDirectory=(()=>{
 const names=new Intl.DisplayNames(['en'],{type:'region'});
 const normalize=s=>String(s||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\d]/gu,'');
 const compare=(a,b)=>a.name.localeCompare(b.name,'en',{numeric:true,sensitivity:'base'});
 const images=new Set(['jpg','jpeg','gif','png','svg','webp','tif','tiff','bmp']);
 const references={'00_Findaport DOCS':'Documents','01_ISPS':'ISPS documents','02_World Atlas and UNLOCODE list':'World atlas and UN/LOCODE','Inland navigation':'Inland navigation'};
 function mediaKind(name){
  const s=name.toLowerCase().replace(/[_.-]+/g,' ');
  if(/satell?i?te|satelit|a[ei]rial|aer[oe]foto|bird.s eye|drone|\b(?:photo|foto|picture|panorama)|a[ée]rien/.test(s))return 'pictures';
  if(/\.pdf$/i.test(name)&&/\b(?:reports?|procedures?|manual|tourist|downtown|chart list|data sheet|study area|reference map|management plan|policy|instructions?|drivers?|visitors?|roro services)\b/.test(s))return null;
  // Dutch municipal maps, cadastral plans and numbered channel survey sheets.
  if(/^gem .+ \d{4}q[1-4] |kaart\b|\b(?:deposit plan|shipping channels|hafnarkort|planimetrie|kartta|carte|(?:fr|bh) \d{2} [a-z]{3} pdf)\b|(?:basin|terminal|harbou?r|port)map\b/.test(s))return 'scheme';
  if(/\b(?:layout|lay out|schem(?:e|atic)|diagram|berth(?:ing)? plan|(?:port|harbou?r|terminal|quay|jetty|site|dock|mooring) (?:plan|map)|anchorages?|approach(?:es)?|(?:port|harbou?r) limits|map|chart|planimetria|bathymetry|batimetri[ac]|plano)\b/.test(s)
     &&!/(?:passage plan|flow ?chart|chart corrections?|plan of action|master ?plan|road ?map|map for drivers|safety plan|plan for |management plan)/.test(s))return 'scheme';
  return null;
 }
 // Sample the original image without smoothing. Charts have large uniform areas
 // separated by sharp edges. Camera images have continuous local colour variation.
 function detectImage(pixels,width){
  let flat=0,white=0,total=0,dominant=0;
  const bins=new Uint32Array(4096);
  for(let i=width*4+4;i<pixels.length;i+=4){
   if(i%(width*4)===0)continue;
   const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
   const key=(r>>4)*256+(g>>4)*16+(b>>4);
   dominant=Math.max(dominant,++bins[key]);
   if(Math.min(r,g,b)>238||pixels[i+3]<32)white++;
   let diff=0;
   for(let j=i;j<i+3;j++)diff=Math.max(diff,Math.abs(pixels[j]-pixels[j-4]),Math.abs(pixels[j]-pixels[j-width*4]));
   if(diff<=3)flat++;
   total++;
  }
  return white/total>.24||dominant/total>.39||flat/total>.53||flat/total>.35&&dominant/total>.25?'scheme':'pictures';
 }
 function directory(data){
  const entries=[],roots=[],points=[],ports=[],byKey=new Map(),notes=new Map(data.warnings.map(([id,lat,lon,km])=>[id,{lat,lon,km}]));
  for(const [id,[pid,name,n,tag]] of data.entries.entries()){
   const parent=entries[pid],dir=n===null,iso=!parent&&dir&&/^[A-Z]{2}$/.test(tag)?tag:null;
   const ext=dir?'':!parent||!tag?(name.includes('.')?name.split('.').pop().toLowerCase():''):tag;
   const e={id,parent,name,dir,n,ext,iso,image:images.has(ext),sheet:['xlsx','xls','ods','csv'].includes(ext),
    title:iso?names.of(iso):!parent&&references[name]||name,children:[],points:[],ports:[],area:[],line:[...parent?.line||[]]};
   e.line.push(e);e.country=e.line[0];e.path=e.line.map(x=>x.name).join('/').toLowerCase();
   if(parent)parent.children.push(e);else roots.push(e);
   entries.push(e);
  }
  const countries=roots.filter(e=>e.iso).sort((a,b)=>a.title.localeCompare(b.title,'en'));
  function add(dir,file,name,code='',lat=null,lon=null){
   const country=dir.country;
   if(!country.iso)return;
   const scope=dir.name==='FaP'&&dir.parent&&!dir.parent.iso?dir.parent:dir;
   const key=(file||dir).path+(dir.iso&&!file?'#'+normalize(name):'');
   if(byKey.has(key))return byKey.get(key);
   const p={key,id:ports.length,name,code,dir,scope,country,file,lat,lon,check:notes.get(file?.id),media:[]};
   p.search=[name,code,country.title,country.name,country.iso,scope.name].map(normalize);
   ports.push(p);byKey.set(key,p);country.ports.push(p);
   (scope.owners??=[]).push(p);
   if(file)file.points.push(p);
   if(lat!==null){
    points.push(p);dir.points.push(p);
    for(const a of dir.line)a.area.push(p);
   }
   return p;
  }
  for(const [dir,doc,name,code,lat,lon] of data.points)add(entries[dir],entries[doc]||null,name,code,lat,lon);
  // Ports with no geocoded card are still useful when they have local material.
  // Skip collections, waterways, publications and empty storage directories.
  const collection=/\b(?:vts|routes|lights|tide|tidal|charts?|waterway|river|ports|gate|publicaciones|publications|soundings|tombigbee|directions)\b|^(?:russian|south australia|adani|balears|great lakes|orkney island|heard island and mcdonald islands|medway|setubal photos)$/i;
  for(const c of countries){
   for(const dir of c.children){
    if(!dir.dir||dir.area.length||dir.owners||collection.test(dir.name)||!dir.children.length)continue;
    const card=dir.children.find(e=>e.ext==='pdf'&&/details?\.pdf$/i.test(e.name)&&e.n>0);
    if(card||dir.children.some(e=>e.image||e.ext==='pdf'))add(dir,card||null,dir.name.replace(/_+$/,''));
   }
   // These island stations have individual images at the country root.
   if(c.iso==='GS'){
    for(const [name,re] of [['Grytviken',/grytvik|gryvtik/i],['Husvik',/husvik/i],['King Edward Point',/king edward point/i],['Leith Harbour',/leith/i],['Prince Olav Harbour',/prince.olav/i],['Stromness',/stromness/i]]){
     const files=c.children.filter(e=>e.image&&re.test(e.name));
     if(!files.length)continue;
     const p=c.ports.find(x=>x.name===name)||add(c,null,name);
     for(const f of files)f.station=p;
    }
   }
   c.ports.sort(compare);
   for(const [i,p] of c.ports.entries())p.duplicate=c.ports[i-1]?.name===p.name||c.ports[i+1]?.name===p.name;
   for(const extra of c.children.filter(d=>d.dir&&/ photos$/i.test(d.name))){
    const p=c.ports.find(p=>normalize(p.name)===normalize(extra.name.replace(/ photos$/i,'')));
    if(p)extra.owners=[p];
   }
  }
  for(const e of entries){
   if(e.dir||!e.n||!e.country.iso||e.points.length)continue;
   if(!e.image&&(e.ext!=='pdf'||mediaKind(e.name)!=='scheme'))continue;
   if(e.station){e.station.media.push(e);continue}
   let scope=e.parent;
   while(scope&&!scope.owners)scope=scope.parent;
   if(!scope||scope.iso&&scope!==e.parent)continue;
   const list=scope.owners;
   let owner=list[0];
   if(list.length>1||scope.iso){
    const key=normalize(e.name);
    owner=list.filter(p=>key.includes(normalize(p.name))||p.code&&key.includes(normalize(p.code)))
     .sort((a,b)=>b.name.length-a.name.length)[0];
    if(!owner&&scope.iso==='HK'&&/^(hk|port-img-)/i.test(e.name))owner=list[0];
    if(!owner&&!scope.iso)owner=list.find(p=>normalize(p.name)===normalize(scope.name));
   }
   if(owner)owner.media.push(e);
  }
  for(const p of ports)p.media.sort(compare);
  return {entries,roots,ports,points,byKey,countries:countries.filter(c=>c.ports.length),references:roots.filter(e=>!e.iso)};
 }
 return {directory,mediaKind,detectImage,normalize};
})();
if(typeof module!=='undefined')module.exports=PortDirectory;
