const test=require('node:test'),assert=require('node:assert/strict');
const {directory,mediaKind,detectImage}=require('../ui/ports.js');
const demo={
 entries:[
 [-1,'Netherlands',null,'NL'],[0,'Rotterdam',null,''],[1,'FaP',null,''],[2,'City details.pdf',100,''],
 [1,'Port layout.jpg',250,''],[2,'Aerial view.jpg',200,''],[0,'Tide Tables',null,''],[6,'2024.pdf',42,''],
 [0,'Delta',null,''],[8,'Delta Details.pdf',321,''],[8,'Delta East Details.pdf',321,''],
 [8,'Delta chart.gif',20,''],[8,'Delta East satellite.jpeg',22,''],[8,'Delta East port scheme.pdf',34,''],
 [0,'Haven',null,''],[14,'Haven satellite.jpg',20,''],[-1,'01_ISPS',null,'--'],[16,'Contact list.csv',23,''],
 [0,'Region',null,''],[18,'Island',null,''],[19,'Island details.pdf',102,''],[1,'Rates.pdf',100,''],
 [0,'Country summary.pdf',245,''],[0,'Pier',null,''],[23,'Pier photo.jpg',300,'']
 ],
 points:[[2,3,'Rotterdam','NLRTM',52,4],[8,9,'Delta','NLDDD',52,3],[8,10,'Delta East','NLDEE',52,4],[19,20,'Island','NLISL',53,4],[23,-1,'Pier','NLPRR',50,5]],warnings:[]
};
test('the sidebar contains ports grouped by country, never raw files or regions',()=>{
 const a=directory(demo);
 assert.deepEqual(a.countries[0].ports.map(p=>p.name),['Delta','Delta East','Haven','Island','Pier','Rotterdam']);
 assert.equal(a.references[0].name,'01_ISPS');
 assert.equal(a.ports.find(p=>p.code==='NLRTM').file.id,3);
 assert.equal(a.points.length,5);
 assert.equal(a.ports.find(p=>p.name==='Pier').file,null);
});
test('an enclosing port owns both its nested and its top-level diagrams',()=>{
 const a=directory(demo),r=a.ports.find(p=>p.name==='Rotterdam');
 assert.deepEqual(r.media.map(x=>x.id).sort(),[4,5]);
 assert.deepEqual(a.ports.find(p=>p.name==='Delta').media.map(x=>x.id),[11]);
 assert.deepEqual(a.ports.find(p=>p.name==='Delta East').media.map(x=>x.id).sort(),[12,13]);
 assert.deepEqual(a.ports.find(p=>p.name==='Haven').media.map(x=>x.id),[15]);
});
test('explicit photo, satellite and chart names stay separate',()=>{
 for(const name of ['City aerial view.jpg','Satellite.png','Port photo.jpeg','Photo 01.jpg'])assert.equal(mediaKind(name),'pictures');
 for(const name of ['port layout.jpg','approaches.gif','terminal scheme.pdf','anchorages.png','chart 04.pdf'])assert.equal(mediaKind(name),'scheme');
 assert.equal(mediaKind('Terminal.jpg'),null);
 assert.equal(mediaKind('Emergency response plan.pdf'),null);
});
test('survey plans are diagrams and text about a port is not a diagram',()=>{
 for(const name of ['Gem-Rotterdam-2014Q1.jpg','Harbour-deposit-plan-2024.pdf','Port_FR_01_OBC.pdf','Harbourkaart.jpg','RiverBasinMap.png'])assert.equal(mediaKind(name),'scheme',name);
 for(const name of ['Anchorage report.pdf','Visitor map.pdf','Approach channel procedure.pdf','Chart list.pdf','Printable tourist map.pdf'])assert.equal(mediaKind(name),null,name);
});
test('unnamed diagrams and photographs use image content',()=>{
 const a=new Uint8ClampedArray(128*100*4);
 for(let i=0;i<a.length;i++)a[i]=i*61%251;
 assert.equal(detectImage(a,128),'pictures');
 a.fill(247);assert.equal(detectImage(a,128),'scheme');
});
