import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];new Function(script);
const order= new Function(script.slice(script.indexOf('function studio601OrderPlan('),script.indexOf('const studio601OrderActions'))+';return studio601OrderPlan')();
const items=[...'ABCDE'].map(id=>({id}));
for(const [ids,mode,expected] of [[['B'],'forward','ACBDE'],[['B'],'backward','BACDE'],[['B'],'front','ACDEB'],[['D'],'back','DABCE'],[['B','C'],'forward','ADBCE'],[['B','C'],'backward','BCADE'],[['B','D'],'forward','ACBED'],[['B','D'],'front','ACEBD'],[['B','D'],'back','BDACE'],[['E'],'forward','ABCDE'],[['A'],'backward','ABCDE'],[['A','B','C','D','E'],'front','ABCDE']]){const result=order(items,ids,mode);assert.equal(result.map(x=>x.id).join(''),expected);assert.equal(items.map(x=>x.id).join(''),'ABCDE');assert.equal(new Set(result).size,5)}
const engine=new Function('matchMedia',script.slice(script.indexOf('function studio520Engine(){'),script.indexOf('function studio520ExportMotion'))+';return studio520Engine()')(()=>({matches:false}));
for(const kind of ['fade','slide','zoom','blur','reveal','float','spin','pulse','parallax','wipe','bounce','drift']){const d=engine.spec({kind,duration:1,repeat:'1'});assert(d.frames.length>=2);assert.equal(d.options.duration,1000)}
assert(!script.includes('studio57Open('));assert(!script.includes('studio581Open('));console.log('PASS syntax, 12 stacking cases and 12 motion specifications');
