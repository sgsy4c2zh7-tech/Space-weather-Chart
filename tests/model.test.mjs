import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultDate,periods,model,impactAt} from '../src/model.mjs';
import {makeXlsx} from '../src/excel.mjs';
test('JST cutoff is exactly 15:00',()=>{
 assert.equal(defaultDate(Date.parse('2026-06-21T05:59:59Z')),'2026-06-20');
 assert.equal(defaultDate(Date.parse('2026-06-21T06:00:00Z')),'2026-06-21');
});
test('chart dimensions and missing-data behaviour',()=>{
 const now=Date.parse('2026-06-21T06:30:00Z'),m=model('2026-06-21',{},now);
 assert.equal(periods(m.date).length,13);assert.equal(m.rows.length,8);assert.equal(m.impacts.length,8);
 assert.ok(m.rows.flat().every(x=>x.level===null));assert.ok(m.impacts.flat().every(x=>x===null));
 const b=makeXlsx(m);assert.deepEqual(Array.from(b.slice(0,4)),[80,75,3,4]);assert.ok(b.length>10000);
});
test('high known risk is retained when another input is missing',()=>{
 let a=Array.from({length:8},()=>({level:null}));a[4]={level:2};assert.equal(impactAt(a)[4],2);
});
