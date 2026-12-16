const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync('ui/navigation.js','utf8'),context);

function setup(){
 const area={clientHeight:600,scrollHeight:600,scrollTop:0};
 const turns=[];
 const wheel=context.pageWheel(area,step=>turns.push(step));
 function send(deltaY,timeStamp,options={}){
  let handled=false;
  wheel({deltaY,deltaX:0,deltaMode:0,timeStamp,preventDefault(){handled=true},...options});
  return handled;
 }
 return {area,turns,send};
}
test('wheel advances and reverses a whole page in either direction',()=>{
 const {send,turns}=setup();
 assert.ok(send(100,0));
 send(120,30);send(-120,100);send(-3,350,{deltaMode:1});send(1,620,{deltaMode:2});
 assert.deepEqual(turns,[1,-1,-1,1]);
});
test('scroll within a page before changing pages at its edge',()=>{
 const {area,send,turns}=setup();
 area.scrollHeight=1000;
 assert.equal(send(100,0),false);
 area.scrollTop=200;
 assert.equal(send(-100,100),false);
 area.scrollTop=399.75;
 assert.ok(send(100,280));
 area.scrollTop=0;
 assert.ok(send(-100,560));
 assert.deepEqual(turns,[1,-1]);
});
test('horizontal scrolling, zoom and modified wheel events are left alone',()=>{
 const {send,turns}=setup();
 for(const opts of [{ctrlKey:true},{shiftKey:true},{altKey:true},{metaKey:true},{deltaX:200}]){
  assert.equal(send(80,100,opts),false);
 }
 assert.equal(send(0,380),false);
 assert.deepEqual(turns,[]);
});
test('a trackpad gesture turns one page and ignores its momentum',()=>{
 const {send,turns}=setup();
 send(1,0);send(1,10);
 assert.deepEqual(turns,[]);
 for(let i=0;i<30;i++)send(9,220+16*i);
 assert.deepEqual(turns,[1]);
 send(50,1000);assert.deepEqual(turns,[1,1]);
});
test('steady mouse wheel rotation can keep turning pages without stopping',()=>{
 const {send,turns}=setup();
 for(let time=0;time<=500;time+=100)send(120,time);
 assert.deepEqual(turns,[1,1,1]);
});
