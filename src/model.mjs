import {reports,reportFlare,imagePhenomenon,ionStorm,dellinger,doseAt} from './source-rules.mjs';
const H=3600000,D=24*H,M=60000,JST=9*H;
export const names=['太陽活動（太陽フレア）','太陽電波バースト','プロトン現象','放射線帯擾乱','磁気嵐（柿岡K）','デリンジャー現象','電離圏正相嵐','電離圏負相嵐'];
export const effects=['HF通信','VHF/UHF/SHF通信','レーダー（干渉・探知誤差）','GPS測位誤差','衛星帯電・誤動作','衛星電子機器・太陽電池劣化','低軌道物体の高度低下','航空機被ばく'];
const base='https://services.swpc.noaa.gov/';
const nict='https://swc.nict.go.jp/';
const trendBase=nict+'cgi-bin/201805100008/swc/spaceWeather.pl?type=trend&lang=ja&date=';
export const urls={flare:base+'json/goes/primary/xray-flares-7-day.json',radio:base+'json/edited_events.json',proton:base+'json/goes/primary/integral-protons-7-day.json',e1:base+'json/goes/primary/integral-electrons-7-day.json',e2:base+'json/goes/secondary/integral-electrons-7-day.json',kp:base+'products/noaa-planetary-k-index.json',forecast:nict+'data/api/spaceWeather-ja-forecast.json',current:nict+'cgi-bin/201805100008/swc/spaceWeather.pl?type=spaceweather&lang=ja',report:nict+'data/api/report-ja-daily-latest.json',ion:nict+'trend/ionosphere.html',dellinger:nict+'trend/dellinger.html',indices:base+'text/daily-solar-indices.txt'};
export function parseTime(x){if(typeof x!=='string'||!x.trim())return NaN;let s=x.trim().replace(' ','T');return Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(s)?s:s+'Z')}
export const dateKey=t=>new Date(t+JST).toISOString().slice(0,10);
const local=t=>new Date(t+JST).toISOString().slice(5,16).replace('T',' ');
const tlabel=t=>new Date(t+JST).toISOString().slice(11,16).replace(':','')+'I';
const severity=(x,a,b)=>x>=b?2:x>=a?1:0;
const result=(level,detail,source,extra={})=>({level,detail,source,...extra});
const unknown=(detail,source='')=>result(null,detail,source);
export function defaultDate(now=Date.now()){return dateKey(now-15*H)}
function midnight(date){if(!/^\d{4}-\d{2}-\d{2}$/.test(date))throw Error('日付が不正です');let t=Date.parse(date+'T00:00:00+09:00');if(!Number.isFinite(t)||dateKey(t)!==date)throw Error('日付が不正です');return t}
function daylight(t){let begin=null,end=null;for(let x=t;x<t+D;x+=5*M)if(lit(x)){if(begin===null)begin=x;end=x+5*M}return [begin??t+6*H,end??t+18*H]}
export function periods(date){let t=midnight(date);let arr=[];for(let d=-5;d<0;d++){let start=t+d*D;arr.push({label:dateKey(start).slice(5).replace('-','/'),sub:(-d)+'日前',start,end:start+D,forecast:false})}
for(let [a,b] of [[0,6],[6,12],[12,15]])arr.push({label:date.slice(5).replace('-','/'),sub:String(a).padStart(2,'0')+'I–'+String(b).padStart(2,'0')+'I',start:t+a*H,end:t+b*H,forecast:false});
let [,sunset]=daylight(t),[rise2,set2]=daylight(t+D),endToday=Math.max(t+15*H,sunset);
for(let [start,end,label,day] of [[t+15*H,endToday,'日中',true],[endToday,t+D,'夜',false],[t+D,rise2,'明け方',false],[rise2,set2,'日中',true],[set2,t+2*D,'夜',false]])arr.push({label:dateKey(start).slice(5).replace('-','/'),sub:label,start,end,forecast:true,day});
return arr}
const clean=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<1e30;
const inP=(t,p)=>t>=p.start&&t<p.end;
const overlaps=(a,b,p)=>a<p.end&&b>p.start;
const forecastScore=(o,k)=>{let x=o?.items?.find(i=>i.key===k)?.level?.score;return Number.isInteger(Number(x))&&Number(x)>0?Number(x):null};
async function fetchOne(key,url){
 try{const r=await fetch(url,{signal:AbortSignal.timeout(17000),headers:{Accept:'application/json, text/plain, */*'}});if(!r.ok)throw Error('HTTP '+r.status);const data=key==='indices'||key==='daily'?await r.text():await r.json();if(data?.error)throw Error('NICT '+(data.error.code||'error'));return {ok:true,data,url}}
 catch(e){return {ok:false,data:null,url,error:String(e.message||e).slice(0,160)}}
}
export async function refreshForecast(data,cut,{attempts=4,delayMs=30000}={}){
 // Wait briefly for publication of today's 15:00 JST issue; never replace it with yesterday's.
 for(let i=0;i<attempts&&parseTime(data.forecast?.data?.datetime_from)!==cut&&Date.now()>=cut&&Date.now()<cut+2*H;i++){
  console.log('NICT 15:00 JST forecast not yet available; retry '+(i+1)+'/'+attempts);
  await new Promise(r=>setTimeout(r,delayMs));
  const next=await fetchOne('forecast',urls.forecast);
  if(next.ok||!data.forecast?.ok)data.forecast=next;
 }
}
export async function acquire(date){const t=midnight(date);const keys=['flare','radio','proton','e1','e2','kp','forecast','current','report','indices'];
 const out=Object.fromEntries(await Promise.all(keys.map(async k=>[k,await fetchOne(k,urls[k])])));
 const hek=new URL('https://www.lmsal.com/hek/her');for(const [k,v] of Object.entries({cmd:'search',type:'column',event_type:'FL',event_starttime:new Date(t-5*D).toISOString().slice(0,19),event_endtime:new Date(t+15*H).toISOString().slice(0,19),event_coordsys:'helioprojective',x1:-1200,x2:1200,y1:-1200,y2:1200,param0:'FRM_Name',op0:'=',value0:'SSW Latest Events'}))hek.searchParams.set(k,v);
 out.lmsal=await fetchOne('lmsal',hek.href);

 await Promise.all([...Array.from({length:6},(_,i)=>{let d=dateKey(t+(i-6)*D);return fetchOne('trend',trendBase+d.replaceAll('-','')).then(r=>out['trend'+d]=r)}),...Array.from({length:6},(_,i)=>{let d=dateKey(t+(i-5)*D),u=Date.parse(d+'T00:00:00Z'),year=new Date(u).getUTCFullYear(),doy=Math.floor((u-Date.UTC(year,0,1))/D)+1;let uri='https://www2.nict.go.jp/spe/swc/data/report/daily/ja/d'+year+String(doy).padStart(3,'0')+'_00.txt';return Promise.all([fetchOne('daily',uri).then(r=>out['daily'+d]=r),fetchOne('daily',uri.replace('_00.txt','_12.txt')).then(r=>out['daily'+d+'_12']=r)])})]);
 if(out.report.ok){const body=out.report.data?.items?.[0]?.body;if(body){let u=new URL(body.replace(/^http:/,'https:'));if(u.hostname==='www2.nict.go.jp'||u.hostname==='swc.nict.go.jp')out.daily=await fetchOne('daily',u.href)}}
 return out
}
// Level: 0 calm, 1 active, 2 very active, null not verified. Use actual local K, not planetary Kp.
function sampled(rows,energy){return (Array.isArray(rows)?rows:[]).filter(x=>x.energy===energy&&clean(x.flux)&&Number.isFinite(parseTime(x.time_tag))).map(x=>({t:parseTime(x.time_tag),v:x.flux})).sort((a,b)=>a.t-b.t)}
function harmonize(x){let m=new Map();for(let r of x)m.set(r.t,Math.max(m.get(r.t)||0,r.v));return [...m].map(([t,v])=>({t,v})).sort((a,b)=>a.t-b.t)}
function coverage(rows,p,step){let times=new Set(rows.filter(x=>inP(x.t,p)).map(x=>x.t));let expected=Math.ceil((p.end-p.start)/step);return Math.min(1,times.size/expected)}
function intervals(rows,p,threshold,step){let lines=[],start=null,last=null,max=0;const close=()=>{if(start!==null){lines.push(tlabel(start)+'–'+tlabel(Math.min(last+step,p.end))+'（最大 '+max.toPrecision(3)+'）');start=null;max=0}};for(const r of rows.filter(r=>inP(r.t,p))){if(r.v>=threshold){if(start!==null&&r.t-last>step*1.1)close();if(start===null)start=r.t;last=r.t;max=Math.max(max,r.v)}else close()}close();return lines.join(' / ')}
function plotRows(rows,p,low,high,unit,source,step=5*M){
 const sub=rows.filter(x=>inP(x.t,p)),cov=coverage(rows,p,step);const mx=sub.length?Math.max(...sub.map(r=>r.v)):NaN;
 if(!sub.length)return unknown('期間内データなし',source);
 const lev=severity(mx,low,high),detail='最大 '+mx.toPrecision(4)+' '+unit+' / データ取得率 '+Math.round(cov*100)+'%';
 if(cov<.99&&lev<2)return unknown(detail+'（欠測のため最大レベル未確定）'+(lev?'; 検出: '+intervals(rows,p,low,step):''),source);
 return result(lev,detail+(lev?' / '+low+'以上 '+intervals(rows,p,low,step):'')+(lev===2?' / '+high+'以上 '+intervals(rows,p,high,step):''),source)
}
function fluence(rows){let x=harmonize(rows),map=new Map(x.map(r=>[r.t,r.v])),out=[];for(let r of x){if(r.t%(H)!==0)continue;let sum=0,good=0;for(let i=0;i<288;i++){let v=map.get(r.t-i*5*M);if(clean(v)){sum+=v*300;good++}}if(good===288)out.push({t:r.t,v:sum})}return out}
function solarAltitude(t,lat,lon){let n=(t-Date.UTC(2000,0,1,12))/D;let g=(357.529+.98560028*n)*Math.PI/180;let q=280.459+.98564736*n;let l=(q+1.915*Math.sin(g)+.020*Math.sin(2*g))*Math.PI/180;let e=(23.439-.00000036*n)*Math.PI/180;let ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l));let dec=Math.asin(Math.sin(e)*Math.sin(l));let sid=(280.46061837+360.98564736629*n+lon)*Math.PI/180;let phi=lat*Math.PI/180;return Math.asin(Math.sin(phi)*Math.sin(dec)+Math.cos(phi)*Math.cos(dec)*Math.cos(sid-ra))*180/Math.PI}
const lit=t=>solarAltitude(t,43.33,145.58)>-.833||solarAltitude(t,24.47,123.00)>-.833;
function anyDay(a,b){for(let t=a;t<=b;t+=5*M)if(lit(t))return true;return lit(b)}
function radioRows(raw){return (Array.isArray(raw)?raw:[]).filter(x=>x.type==='RBR').map(x=>({a:parseTime(x.begin_datetime),b:parseTime(x.end_datetime),v:Number(x.particulars1),f:Number(x.frequency),obs:x.observatory})).filter(x=>Number.isFinite(x.a)&&Number.isFinite(x.b)&&x.v>=5000&&x.f>0&&x.b>=x.a)}
function radioFor(raw,p){if(!Array.isArray(raw)||!raw.length)return unknown('イベントリスト未取得',urls.radio);
 let oldest=Math.min(...raw.map(x=>parseTime(x.begin_datetime)).filter(Number.isFinite));
 if(oldest>p.start)return unknown('イベント履歴の対象外',urls.radio);
 let rs=radioRows(raw).filter(x=>overlaps(x.a,Math.max(x.b,x.a+M),p)&&anyDay(Math.max(x.a,p.start),Math.min(Math.max(x.b,x.a+M),p.end)));
 // 1 report per frequency + overlapping time, use highest flux, merged interval.
 let merged=[];for(let r of rs.sort((a,b)=>a.a-b.a)){let o=merged.find(x=>x.f===r.f&&r.a<=x.b+M&&r.b>=x.a-M);if(o){o.a=Math.min(o.a,r.a);o.b=Math.max(o.b,r.b);o.v=Math.max(o.v,r.v)}else merged.push({...r})}
 let lv=merged.length?Math.max(...merged.map(x=>severity(x.v,5000,10000))):0;
 let detail=merged.map(x=>x.f+'MHz '+x.v+'sfu '+local(x.a)+'–'+local(x.b)).join(' / ')||'対象イベントなし（NOAA速報・遅延あり）';
 return result(lv,detail,urls.radio,{radioGps:merged.filter(x=>x.f===1415).reduce((s,x)=>Math.max(s,severity(x.v,5000,10000)),0),radioComm:merged.filter(x=>[245,410,610,1415,2695,4995,8800,15400].includes(x.f)).reduce((s,x)=>Math.max(s,severity(x.v,5000,10000)),0)})
}
function flareFor(raw,p){if(!Array.isArray(raw)||!raw.length)return unknown('GOESイベント一覧未取得',urls.flare);
 let oldest=Math.min(...raw.map(x=>parseTime(x.begin_time)).filter(Number.isFinite));if(oldest>p.start)return unknown('7日間履歴の範囲外',urls.flare);
 let ev=raw.filter(x=>inP(parseTime(x.max_time),p)&&/^[MX]\d/.test(x.max_class||''));
 let u=[...new Map(ev.map(x=>[x.max_time+'|'+x.max_class,x])).values()];
 let level=u.some(x=>x.max_class.startsWith('X'))?2:u.length?1:0;
 let count=u.filter(x=>x.max_class.startsWith(level===2?'X':'M')).length;
 return result(level,u.length?u.map(x=>x.max_class+' '+local(parseTime(x.max_time))+'I').join(' / '):'Mクラス以上なし（GOES速報）',urls.flare,{count})
}
function lmsalFlare(data,p){
 const raw=data.lmsal?.data?.result;
 if(!Array.isArray(raw)||data.lmsal?.data?.overmax)return null;
 const ev=raw.filter(x=>inP(parseTime(x.event_peaktime),p)&&/^[MX]\d/i.test(x.fl_goescls||'')&&!x.event_endtime?.includes('0000')).map(x=>({t:parseTime(x.event_peaktime),cl:x.fl_goescls.toUpperCase()}));
 const uniq=[...new Map(ev.map(x=>[x.t+'|'+x.cl,x])).values()];
 // A positive SolarSoft event is preferred. An empty HEK result is not a completeness guarantee; use SWPC instead.
 if(!uniq.length)return null;
 let level=uniq.some(x=>x.cl[0]==='X')?2:1;
 return result(level,uniq.map(x=>x.cl+' '+local(x.t)+'I').join(' / '),data.lmsal.url,{count:uniq.filter(x=>x.cl[0]===(level===2?'X':'M')).length});
}
function selectedFlare(data,p,cut){
 let nictCut=cut-6*H;
 if(p.end<=nictCut)return reportFlare(data,p)||lmsalFlare(data,p)||flareFor(data.flare?.data,p);
 if(p.start>=nictCut)return lmsalFlare(data,p)||flareFor(data.flare?.data,p);
 let l=reportFlare(data,{...p,end:nictCut})||lmsalFlare(data,{...p,end:nictCut})||flareFor(data.flare?.data,{...p,end:nictCut});
 let r=lmsalFlare(data,{...p,start:nictCut})||flareFor(data.flare?.data,{...p,start:nictCut});
 let lv=l.level===2||r.level===2?2:l.level===null||r.level===null?null:Math.max(l.level,r.level);
 return result(lv,l.detail+' / '+r.detail,l.source+' | '+r.source,{count:[l,r].filter(x=>x.level===lv).reduce((n,x)=>n+(x.count||0),0)});
}
function trendQuiet(data,p,key){let left=p.start;
 const list=Object.entries(data).filter(([k,x])=>k.startsWith('trend')&&x.ok).map(([k,x])=>({a:parseTime(x.data.datetime_from),b:parseTime(x.data.datetime_to),level:forecastScore(x.data,key),url:x.url})).filter(x=>Number.isFinite(x.a)&&Number.isFinite(x.b)&&x.level===1).sort((a,b)=>a.a-b.a);
 for(let x of list)if(x.a<=left&&x.b>left)left=x.b;
 return left>=p.end
}
function reportText(x){return String(x||'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ')}
function observedMag(data,p,kpRows){let day=dateKey(p.start);let rec=data['daily'+dateKey(p.start+D)]?.ok?data['daily'+dateKey(p.start+D)]:data.daily;let raw=reportText(rec?.data);let m=raw.match(new RegExp(Number(day.slice(5,7))+'月'+Number(day.slice(8,10))+'日の地磁気K指数[^。]*最大のK指数は、?(\\d)でした'));
 if(p.end-p.start===D&&m){let n=Number(m[1]);return result(severity(n,5,7),'柿岡 日最大K='+n,rec.url,{k:n})}
 if(trendQuiet(data,p,'mag'))return result(0,'NICT地磁気擾乱 Lv.1（対象期間を含む現況集計）',nict+'trend/');
 let kp=kpRows.filter(x=>inP(x.t,p));let note=kp.length?'（参考：惑星Kp最大 '+Math.max(...kp.map(x=>x.v)).toFixed(2)+'。柿岡Kではない）':'';
 return unknown('柿岡の3時間K未取得。要確認 '+note,nict+'trend/')
}
function obsIono(data,p,key){if(trendQuiet(data,p,key))return result(0,'NICT現況集計 Lv.1（期間全体をカバー）',nict+'trend/');
 return unknown(key==='istorm'?'NICT I-scale グラフで正相・負相・地域・時刻を確認':'NICTイオノグラムで発生地域と時刻を確認',key==='istorm'?urls.ion:urls.dellinger)}
function fcast(data,p,rows,index){let f=data.forecast?.data;let from=parseTime(f?.datetime_from),to=parseTime(f?.datetime_to);if(!Number.isFinite(from)||!Number.isFinite(to)||from>p.start)return unknown('対象のNICT15時予報なし',urls.forecast);
 let s=k=>forecastScore(f,k),fl=s('flare'),m=s('mag'),e=s('radiation'),ion=s('istorm');
 let note='NICT15時予報 '+local(from)+'–'+local(to)+(to<p.end?' / 公式有効期間外：元チャート方式の参考延長（独立予報ではない）':'');
 let lv=null;switch(index){
 case 0:lv=fl==null?null:severity(fl,3,4);break;
 case 1:case 5:lv=p.day?(fl==null?null:severity(fl,3,4)):0;note+=' / フレア予報に基づく日中の見積り';break;
 case 2:{let last=rows[2][7]?.level;let pr=s('proton');let rep=reports(data).find(x=>x.time<=from);let m=rep?.text.match(/今後[^。]*プロトン粒子の最大フラックスは、?\s*(\d+(?:\.\d+)?)\s*PFU未満/);lv=last===0&&(pr===1||(m&&Number(m[1])<1000))?0:null;note+=' / NICT日報の予報と直近観測を照合'+(rep?' '+rep.url:'');break}
 case 3:lv=e==null?null:severity(e,3,4);break;
 case 4:lv=m==null?null:severity(m,3,5);break;
 case 6:case 7:{
   if(ion===1)lv=0;else if(ion===2||ion===3){
    let recent=rows[4].slice(4,8).map(x=>x.level),thisPol=rows[index].slice(5,8).map(x=>x.level),other=rows[index===6?7:6].slice(5,8).map(x=>x.level);
    if(m==null)lv=null;
    else if(m<=2&&recent.some(x=>x>0))lv=ion-1;
    else if(m<=2&&recent.every(x=>x===0)&&thisPol.every(x=>x===0)&&other.some(x=>x>0))lv=0;
    else if(m<=2&&(recent.includes(null)||thisPol.includes(null)||other.includes(null)))lv=null;
    else lv=ion-1;
   }note+=' / 元チャートの正負相判定（直近柿岡Kと正負相現況を参照）';break;
 }
 }
 return result(lv,lv==null?note+'（判定保留）':note,urls.forecast,index===1?{radioGps:lv,radioComm:lv}:index===4?{k:m===5?7:m===4?6:m===3?5:m===2?4:m===1?3:null}:{})
}
function maxRisk(...ls){return ls.includes(2)?2:ls.includes(null)?null:Math.max(...ls)}
export function impactAt(col){let [f,r,p,e,k,d,ip,inn]=col;let hv=inn.level===2?1:inn.level===null?null:0;
 return [maxRisk(d.level,hv),maxRisk(r.level,ip.level),maxRisk(r.level,ip.level),maxRisk(r.radioGps??(r.level===0?0:null),ip.level),maxRisk(e.level,k.level),p.level,k.level,null]
}
export function model(date,data,now=Date.now()){
 let ps=periods(date), a=k=>data[k]?.data;
 let p=harmonize(sampled(a('proton'),'>=10 MeV')),e1=fluence(sampled(a('e1'),'>=2 MeV')),e2=fluence(sampled(a('e2'),'>=2 MeV'));
 let em=harmonize([...e1,...e2]);
 let kp=(Array.isArray(a('kp'))?a('kp'):[]).map(x=>({t:parseTime(x.time_tag),v:Number(x.Kp)})).filter(x=>Number.isFinite(x.t)&&clean(x.v));
 let rows=names.map(()=>[]);
 for(let q of ps.filter(x=>!x.forecast)){
  let r=[selectedFlare(data,q,ps[8].start),radioFor(a('radio'),q),plotRows(p,q,1000,10000,'PFU',urls.proton),imagePhenomenon(data,q,'electronPlot'),imagePhenomenon(data,q,'kakioka'),dellinger(data,q),ionStorm(data,q,'IP'),ionStorm(data,q,'IN')];
  if(q.end>now-3*H&&r[1].level===0)r[1]=unknown('SWPCイベントリストには最大約3時間の速報遅延。'+r[1].detail,r[1].source);
  // Do not report quiet for a period that hasn't finished or when data is not yet published.
  if(q.end>now)r=r.map(x=>unknown('観測期間が未終了',x.source));
  let coverageEnd=Math.max(...p.map(x=>x.t),-Infinity);
  if(coverageEnd<q.end-15*M){for(let i of [1])if(r[i].level!==2)r[i]=unknown('直近観測時刻が対象期間末より前。'+r[i].detail,r[i].source)}
  r.forEach((x,i)=>rows[i].push(x))
 }
 let exactForecast=parseTime(a('forecast')?.datetime_from)===ps[8].start;for(let q of ps.filter(x=>x.forecast))names.forEach((_,i)=>rows[i].push(exactForecast?fcast(data,q,rows,i):unknown('基準日15時発行のNICT予報が未取得',urls.forecast)));
 let impacts=effects.map(()=>[]),impactDetails=effects.map(()=>[]);for(let i=0;i<ps.length;i++){let d=ps[i].forecast?{level:null,detail:'航空機線量の予報マップなし／手動確認',source:'https://wasavies.nict.go.jp/WorldDoseIcao.html'}:doseAt(data,ps[i]);impactAt(rows.map(r=>r[i])).forEach((v,j)=>{impacts[j].push(j===7?d.level:v);let ids=[[5,7],[1,6],[1,6],[1,6],[3,4],[2],[4],[]][j];impactDetails[j].push(j===7?d.detail+'\n'+d.source:ids.map(x=>names[x]+'：'+rows[x][i].detail).join('\n'));});}
 let statuses=Object.entries(data).map(([k,v])=>({key:k,ok:v.ok,url:v.url,error:v.error||'',updated:v.data?.updated||v.data?.update||(v.data?.maps?.[0]?.update)||''}));
 let report=reportText(a('daily'+date)||a('daily'));let sun=report.match(/(\d+月\d+日)の太陽黒点相対数（SILSO\/ROB）は、(\d+)/);
 let latest=kp.filter(x=>x.t<ps[7].end).sort((a,b)=>b.t-a.t)[0];
 return {date,generated:new Date(now).toISOString(),periods:ps,names,effects,rows,impacts,impactDetails,forecastLevels:Object.fromEntries(["flare","mag","radiation","istorm"].map(k=>[k,(exactForecast?forecastScore(a("forecast"),k):null)])),sources:statuses,forecastFrom:a('forecast')?.datetime_from||null,forecastTo:a('forecast')?.datetime_to||null,sunspot:sun?{date:sun[1],value:Number(sun[2])}:null,kp:latest?{time:local(latest.t),value:latest.v}:null}
}
