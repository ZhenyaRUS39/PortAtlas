// Run the same parser used by the viewer against synthetic PDF text.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context=vm.createContext({});
const source=fs.readFileSync('ui/scan.js','utf8');
vm.runInContext(source,context);
test('accepts extra spacing around the degree symbols and straight or curly minutes',()=>{
 for(const text of [
  "Example, Region Position 12°30'N 034°15'W UN Locode ZZ999",
  "Example, Region Position 12 ° 30′N 034 ° 15′W UN Locode ZZ999"
 ]){
  assert.deepEqual(Array.from(context.parseCard(7,text)),[7,'Example','ZZ999',12.5,-34.25]);
 }
});
test('rejects invalid coordinates and missing positions',()=>{
 for(const text of ["Example Position 12°60'N 034°15'W","Example Position 91°00'S 034°15'W",'Example']){
  assert.equal(context.parseCard(7,text),undefined);
 }
});
