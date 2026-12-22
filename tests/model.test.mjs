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

test('NICT I-scale image records are used by both polarity and region',async()=>{
 const {ionStorm}=await import('../src/source-rules.mjs');
 let p={start:0,end:10800000},data={fof2Plot:{data:{records:[]}},tecPlot:{data:{records:[{start:0,end:p.end,level:1,polarity:'IN',region:'北日本',panel:1}]}}};
 assert.equal(ionStorm(data,p,'IN').level,1);
 assert.equal(ionStorm(data,p,'IP').level,null);
});
test('K image preliminary values are not replaced with planetary Kp',async()=>{
 const {imagePhenomenon}=await import('../src/source-rules.mjs');
 const p={start:0,end:10800000};
 assert.equal(imagePhenomenon({kakioka:{data:{records:[{start:0,end:p.end,level:null,k:null}]}}},p,'kakioka').level,null);
 assert.equal(imagePhenomenon({kakioka:{data:{records:[{start:0,end:p.end,level:2,k:7}]}}},p,'kakioka').level,2);
});
test('NICT daily report priority and weak Dellinger',async()=>{
 const {reportFlare,dellinger}=await import('../src/source-rules.mjs');
 const time=Date.parse('2026-06-21T09:00:00+09:00');
 const data={daily:{ok:true,url:'https://swc.nict.go.jp/report/',data:'【今日の宇宙天気情報（2026年6月21日 09時00分JST）】<br>■過去3日間における目立ったフレアの発生状況<br>目立ったフレアの発生はありませんでした。<br>■次の項目<br>【デリンジャー現象】<br>日本上空でデリンジャー現象の発生は確認されませんでした。<br>【次】'}};
 assert.equal(reportFlare(data,{start:time-3600000,end:time}).level,0);
 assert.equal(dellinger(data,{start:time-3600000,end:time}).level,0);
});
