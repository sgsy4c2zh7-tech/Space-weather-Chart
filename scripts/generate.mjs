import {mkdir,writeFile,copyFile,readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {acquire,refreshForecast,model,defaultDate} from '../src/model.mjs';
import {ionogramTimes} from '../src/source-rules.mjs';
import {makeXlsx} from '../src/excel.mjs';

const date=process.env.CHART_DATE||defaultDate(),out=resolve(process.argv[2]||'_site');
if(out===resolve('.') || out===resolve('/'))throw Error('Choose a separate output directory');
const cut=Date.parse(date+'T15:00:00+09:00');
const retentionDays=10, oldest=cut-retentionDays*86400000;
const data=await acquire(date);
const forecastReady=refreshForecast(data,cut);
const cacheDir=resolve('.swift-chart-cache'),cacheFile=resolve(cacheDir,'image-evidence.json');
let prev={};try{prev=JSON.parse(await readFile(cacheFile,'utf8'))}catch{}
let images={};try{
 images=await new Promise((ok,fail)=>{
  const child=spawn('python3',[fileURLToPath(new URL('./read_images.py',import.meta.url)),'--date',date],{stdio:['pipe','pipe','inherit']});
  let stdout='';child.stdout.setEncoding('utf8');child.stdout.on('data',x=>stdout+=x);
  child.on('error',fail);child.on('close',code=>{if(code!==0)fail(Error('image reader returned '+code));else try{ok(JSON.parse(stdout))}catch(e){fail(e)}});
  child.stdin.end(JSON.stringify({ionogramTimes:ionogramTimes(data,cut)}));
  const timeout=setTimeout(()=>child.kill('SIGTERM'),12*60*1000);child.on('close',()=>clearTimeout(timeout));
 });
}catch(e){console.warn('Image reading unavailable:',e.message)}
// Retain date-stamped observations only, no source images or original documents.
// A successful new reading replaces old values for the same time/panel. An unavailable new image leaves verified prior observations.
for(const k of ['kakioka','electronPlot','fof2Plot','tecPlot','icaoMaps']){
 const old=prev[k]?.data?.records||[],fresh=images[k]?.data?.records||[];
 const key=r=>[r.start,r.end,r.panel??'',r.polarity??''].join('|');
 const map=new Map(old.filter(x=>x.end>oldest&&x.start<cut).map(x=>[key(x),x]));
 for(const r of fresh){if(r.start>=cut||r.end<=oldest)continue;const prior=map.get(key(r));if(r.level!==null||!prior||prior.level===null)map.set(key(r),r)}
 let img=images[k]||{ok:false,url:prev[k]?.url||'',error:'画像読取処理未実行',data:{}};
 img.data={...(img.data||{}),records:[...map.values()]};
 if(old.length&&!img.ok)img.error=(img.error||'')+'／既取得の時刻付き判定を使用';
 data[k]=img;
}
if(images.ionograms)data.ionograms=images.ionograms;
await mkdir(cacheDir,{recursive:true});
await writeFile(cacheFile,JSON.stringify(Object.fromEntries(['kakioka','electronPlot','fof2Plot','tecPlot','icaoMaps'].map(k=>[k,{url:data[k].url,data:{records:data[k].data.records}}]))));
await forecastReady;
const m=model(date,data);
const successes=m.sources.filter(x=>x.ok).length;
if(!successes)throw Error('All space-weather data sources failed; previous Pages deployment will be retained');
if(m.rows.length!==8||m.rows.some(r=>r.length!==13)||m.impacts.length!==8)throw Error('Unexpected chart dimensions');
await mkdir(out,{recursive:true});
await copyFile(new URL('../web/index.html',import.meta.url),resolve(out,'index.html'));
await writeFile(resolve(out,'latest.json'),JSON.stringify(m,null,2));
const xlsx=makeXlsx(m);
if(xlsx[0]!==80||xlsx[1]!==75)throw Error('Invalid workbook ZIP signature');
await writeFile(resolve(out,'latest.xlsx'),xlsx);
await writeFile(resolve(out,'SWIFT_Weather_Chart_'+date+'.xlsx'),xlsx);
await writeFile(resolve(out,'.nojekyll'),'');
// Archive the retrieved public source data, separate from the Pages publication.
const archiveDir=resolve('_archive');
await mkdir(archiveDir,{recursive:true});
await writeFile(resolve(archiveDir,'source-data.json'),JSON.stringify({date,cut,generatedAt:new Date().toISOString(),retentionDays,sources:data}));
console.log('基準日: '+date+' | 取得: '+successes+'/'+m.sources.length+' | 要確認: '+m.rows.flat().filter(x=>x.level===null).length+' / 104 | XLSX: '+xlsx.byteLength+' bytes');
