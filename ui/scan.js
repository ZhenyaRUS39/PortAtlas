'use strict';
function parseCard(id,text){
 const m=text.match(/^(.{1,160}?)\s+Position\s+(\d{1,2})\s*°\s*(\d{1,2})['′]\s*([NS])\s+(\d{1,3})\s*°\s*(\d{1,2})['′]\s*([EW])/i);
 if(!m||+m[3]>=60||+m[6]>=60)return;
 const name=m[1].split(/, | Updated /)[0].trim();
 const code=text.match(/\bUN\s*Locode\s+([A-Z0-9]{5})\b/i)?.[1].toUpperCase()||'';
 const dec=(d,min,h)=>(+d+min/60)*(/[SW]/i.test(h)?-1:1);
 const lat=dec(m[2],m[3],m[4]),lon=dec(m[5],m[6],m[7]);
 if(name&&name.length<=120&&Math.abs(lat)<=90&&Math.abs(lon)<=180)
  return [id,name,code,lat,lon];
}
const scan=(()=>{
 let inspection,skipped=0;
 const dialog=()=>$('#scan');
 function start(choice){
  if(dialog().open)return;
  if(choice===undefined&&!root){settings();return}
  $('#toast').hidden=true;
  skipped=0;
  $('#scanTitle').innerHTML=icon('RefreshCw',22)+t('Пересканирование архива','Rescanning archive');
  $('#scanFolder').textContent=choice??root;
  $('#scanCount').textContent=t('Проверяем папку…','Checking folder…');
  $('#scanBar').removeAttribute('value');
  $('#stopScan').disabled=false;
  $('#stopScan').textContent=t('Отмена','Cancel');
  dialog().showModal();
  if(choice===undefined)post('rescan');else post('set',{path:choice});
 }
 function stop(){
  if($('#stopScan').disabled)return;
  $('#stopScan').disabled=true;
  $('#scanCount').textContent=t('Отмена…','Cancelling…');
  inspection?.abort();
  post('cancelScan');
 }
 function setup(){
  $('#rescan').onclick=()=>start();
  $('#selectRoot').onsubmit=ev=>{ev.preventDefault();start($('#rootPath').value)};
  $('#stopScan').onclick=stop;
  dialog().oncancel=ev=>{ev.preventDefault();stop()};
 }
 async function inspect(d){
  const controller=inspection=new AbortController(),signal=controller.signal;
  const cards=[],bar=$('#scanBar');
  bar.max=d.inspect.length;bar.value=0;
  $('#scanFolder').textContent=t('Проверяем координаты в новых и изменённых PDF','Checking coordinates in new and changed PDFs');
  let cursor=0;
  async function readBatch(){
   const worker=new pdfModule.PDFWorker();
   try{
    await worker.promise;
    while(cursor<d.inspect.length){
     const id=d.inspect[cursor++];
     if(signal.aborted)return;
     $('#scanCount').textContent=`PDF · ${bar.value+1} / ${bar.max}`;
     let task;
     try{
      const res=await fetch('/inspect/'+id+'?v='+d.version,{signal});
      if(!res.ok)throw Error('PDF');
      task=pdfModule.getDocument({data:await res.arrayBuffer(),worker,isEvalSupported:false,stopAtErrors:true});
      const page=await (await task.promise).getPage(1);
      const content=await page.getTextContent();
      const card=parseCard(id,content.items.map(x=>x.str).join(' ').replace(/\s+/g,' ').trim().slice(0,420));
      if(card)cards.push(card);
     }catch{if(!signal.aborted)skipped++}
     finally{await task?.destroy().catch(()=>{})}
     if(signal.aborted)return;
     bar.value++;
    }
   }finally{worker.destroy()}
  }
  try{
   pdfModule??=await import('/pdf.min.mjs');
   pdfModule.GlobalWorkerOptions.workerSrc='/pdf.worker.min.mjs';
   const count=Math.min(4,Math.max(1,(navigator.hardwareConcurrency||2)-1),d.inspect.length);
   await Promise.all(Array.from({length:count},readBatch));
   if(!signal.aborted){
    cards.sort((a,b)=>a[0]-b[0]);
    $('#scanFolder').textContent=t('Сверяем позиции с UN/LOCODE','Checking locations against UN/LOCODE');
    bar.removeAttribute('value');
    post('cards',{version:d.version,cards:JSON.stringify(cards)});
   }
  }catch{
   if(!signal.aborted){skipped=d.inspect.length;post('cards',{version:d.version,cards:'[]'})}
  }finally{if(inspection===controller)inspection=null}
 }
 async function refresh(d){
  $('#stopScan').disabled=true;
  $('#scanCount').textContent=t('Обновляем каталог…','Updating catalog…');
  const data=await (await fetch('/catalog.json',{cache:'no-store'})).json();
  const oldPath=relative(current()),open=[...expanded].map(i=>relative(entries[i]));
  const refsOpen=expanded.has(-1);
  clearTimeout(timer);
  disposeViewer();disposeViewer=()=>{};
  const ids=index(data);
  valid=true;
  selection=ids.get(oldPath)??-1;
  expanded.clear();
  if(refsOpen)expanded.add(-1);
  for(const path of open)if(ids.has(path))expanded.add(ids.get(path));
  positions.clear();undo=[];redo=[];matches=search();
  chart.update();
  render(true);
  if(mode==='map'&&$('#q').value.trim())chart.filter();
  if($('#settings').open)$('#settings').close();
  dialog().close();
  toast(t('Готово. Файлов — ','Done. Files — ')+count(d.files)+t(', точек — ',', locations — ')+count(d.locations)+
   (skipped?t('. Не удалось прочитать PDF — ','. Unreadable PDFs — ')+skipped:''));
 }
 function message(d){
  if(d.progress!==undefined){
   $('#scanFolder').textContent=d.folder||t('Проверяем привязки на карте…','Checking map links…');
   $('#scanCount').textContent=t('Найдено файлов — ','Files found — ')+count(d.progress);
  }else if(d.inspect)inspect(d);
  else if(d.updated)refresh(d).catch(()=>location.reload());
  else if(d.cancelled||d.error==='scan'||d.error==='folder'){
   inspection?.abort();dialog().close();
   if(d.cancelled)toast(t('Пересканирование отменено','Rescan cancelled'));
   else{
    const msg=d.error==='folder'?t('Выберите корневую папку World Ports Info 2024.','Choose the World Ports Info 2024 root folder.'):
      t('Не удалось обновить каталог. Сохранён прежний индекс. ','Could not update the catalog. The previous index is still active. ')+(d.detail||'');
    if(!$('#settings').open)settings();
    $('#folderError').textContent=msg;
   }
  }else return false;
  return true;
 }
 return {setup,message};
})();
