const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({});
vm.runInContext(fs.readFileSync('ui/map.js','utf8'),context);
const layout=context.portFanLayout;

test('two ports spread to opposite sides of a central marker',()=>{
 const {slots,capacity}=layout(500,330,1000,660,2);
 assert.equal(slots.length,2);
 assert.ok(capacity>=2);
 assert.ok(slots[0].x<500&&slots[1].x>500);
});

test('port markers and labels stay apart and clear the map controls',()=>{
 for(const [w,h] of [[539,373],[810,506],[1100,668],[1580,860]]){
  const tools=w<1050?{left:15,right:135,top:h-60,bottom:h-16}:{left:w-63,right:w-19,top:20,bottom:140};
  const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  for(const x of [-4,30,w*.25,w*.46,w/2,w*.75,w-9,w+2]){
   for(const y of [-5,40,h/2,h-8,h+4])for(const n of [2,3,6,9,12,48,251]){
    const {slots,capacity}=layout(x,y,w,h,n,tools);
    assert.ok(capacity>=2&&capacity<=12);
    assert.equal(slots.length,Math.min(n,capacity));
    const boxes=[tools,{left:x-23,right:x+23,top:y-23,bottom:y+23}];
    for(const p of slots){
     const box={left:p.left,right:p.left+p.width,top:p.y-23,bottom:p.y+23};
     assert.ok(p.width>=162&&box.left>=8&&box.right<=w-8&&box.top>=8&&box.bottom<=h-8);
     assert.ok(p.x>=box.left+22&&p.x<=box.right-22);
     assert.ok(!boxes.some(b=>intersects(box,b)),JSON.stringify({x,y,w,h,n,box,boxes}));
     boxes.push(box);
    }
   }
  }
 }
});

test('the final page uses the same capacity as the first',()=>{
 const make=n=>layout(91,270,860,540,n);
 const {capacity}=make(135);
 assert.ok(capacity>=4);
 assert.equal(make(1).slots.length,1);
 assert.equal(make(1).capacity,capacity);
 assert.equal(make(capacity+1).slots.length,capacity);
});
