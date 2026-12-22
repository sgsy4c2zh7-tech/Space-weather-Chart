// Public-source rules for the eight chart phenomena. Times are epoch milliseconds.
const H=3600000,D=24*H,M=60000,J=9*H;
const fmt=t=>new Date(t+J).toISOString().slice(5,16).replace('T',' ').replace('-', '/').replace(':','')+'I';
const clip=(x,p)=>x.start<p.end&&x.end>p.start;
const item=(level,detail,source,ext={})=>({level,detail,source,...ext});
const max=x=>x.includes(2)?2:x.includes(null)?null:Math.max(0,...x);
const plain=x=>String(x||'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ');
const parseReportTime=t=>{let m=t.match(/(20\d{2})年\s*(\d{1,2})月\s*(\d{1,2})日\s*(\d{1,2})時\s*(\d{1,2})分\s*JST/);return m?Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5])-J:NaN};
export function reports(data){
 let list=Object.entries(data).filter(([k,v])=>k.startsWith('daily')&&v?.ok).map(([k,v])=>{let text=plain(v.data);return {text,time:parseReportTime(text),url:v.url}}).filter(v=>Number.isFinite(v.time));
 return [...new Map(list.map(v=>[v.time,v])).values()].sort((a,b)=>b.time-a.time);
}
function closestDate(issue,month,day,h=0,min=0,jst=false){
 let ref=new Date(issue+(jst?J:0)),y=ref.getUTCFullYear(),m=ref.getUTCMonth(),cand=[];
 for(let delta=-2;delta<=1;delta++){
  let base=new Date(Date.UTC(y,m+delta,1));
  if(month&&base.getUTCMonth()+1!==month)continue;
  let x=Date.UTC(base.getUTCFullYear(),base.getUTCMonth(),day,h,min)-(jst?J:0);
  if(x<=issue+H)cand.push(x);
 }
 return cand.length?Math.max(...cand):NaN
}
export function reportFlare(data,p){
 let r=reports(data).find(x=>x.time>=p.end&&p.start>=x.time-72*H);
 if(!r)return null;
 let s=r.text.match(/過去3日間における目立ったフレアの発生状況\s*([\s\S]*?)(?=■|\[参考|$)/)?.[1]||'';
 if(/目立ったフレアの発生はありません/.test(s))return item(0,'NICT日報：M/Xフレアなし',r.url,{count:0});
 let lines=s.split(/\n+/),ev=[];for(let line of lines){
  let a=line.match(/(\d{1,2})月\s*(\d{1,2})日\s*(\d{1,2})[:時](\d{1,2})(?:分)?/),b=line.match(/\b([MX]\d+(?:\.\d+)?)\b/i);
  if(a&&b){let t=closestDate(r.time,+a[1],+a[2],+a[3],+a[4]);if(Number.isFinite(t))ev.push({t,cl:b[1].toUpperCase()})}
  else if(b)return null; // ambiguous format, fallback
 }
 if(!ev.length)return null;
 let e=ev.filter(x=>x.t>=p.start&&x.t<p.end),l=e.some(x=>x.cl[0]==='X')?2:e.length?1:0;
 let count=e.filter(x=>x.cl[0]===(l===2?'X':'M')).length;
 return item(l,e.length?e.map(x=>x.cl+'('+fmt(x.t)+')').join('\n'):'NICT日報：該当期間にM/Xなし',r.url,{count})
}
// Dellinger reports use 15-minute JST slots and geographically translated station names.
export function dellingerEvents(data){
 let out=[];
 for(let r of reports(data)){
  let s=r.text.match(/【デリンジャー現象】\s*([\s\S]*?)(?=【|\[参考|---|$)/)?.[1]||'';
  if(!s)continue;
  let quiet=/日本上空でデリンジャー現象(?:の発生)?は確認されませんでした/.test(s);
  if(quiet){out.push({start:r.time-D,end:r.time,quiet:true,url:r.url});continue}
  let recognized=false;
  for(let line of s.split(/[。\n]+/)){
   if(!/デリンジャー現象が発生/.test(line))continue;
   let a=line.match(/(?:(\d{1,2})月)?(\d{1,2})日\s*(\d{1,2})時(?:(\d{1,2})分)?(?:から|に)/);
   if(!a)continue;
   let start=closestDate(r.time,a[1]?+a[1]:null,+a[2],+a[3],+(a[4]||0),true);
   let b=line.slice((a.index||0)+a[0].length).match(/(?:(\d{1,2})日)?\s*(\d{1,2})時(?:(\d{1,2})分)?(?:に|まで)/);
   let end=b?closestDate(r.time,null,+(b[1]||a[2]),+b[2],+(b[3]||0),true)+15*M:start+15*M;
   if(!Number.isFinite(start)||!Number.isFinite(end)||end<start||end-start>12*H)continue;
   let regions=/日本各地|全国/.test(line)?['日本各地']:[['稚内','北日本'],['国分寺','東日本'],['山川','西日本'],['大宜見','南西諸島'],['沖縄','南西諸島']].filter(([a])=>line.includes(a)).map(x=>x[1]);
   out.push({start,end,weak:line.includes('弱い'),regions,quiet:false,url:r.url,reportTime:r.time});
   recognized=true;
  }
  // Coverage of a report is explicit only if all stated events were parsed.
  if(recognized)out.push({start:r.time-D,end:r.time,quiet:true,containsEvents:true,url:r.url});
 }
 return out
}
export function ionogramTimes(data,cut){
 const ev=dellingerEvents(data).filter(x=>!x.quiet&&!x.weak&&x.end>=cut-6*D&&x.start<cut);
 let out=new Set();for(let x of ev)for(let t=x.start;t<Math.min(x.end,cut);t+=15*M){out.add(t);out.add(t-15*M);out.add(t-30*M)}
 return [...out].sort((a,b)=>b-a)
}
const urls={kakioka:'https://swc.nict.go.jp/data/latest/plots/latest_kakioka_kindex.png',electronPlot:'https://swc.nict.go.jp/data/latest/plots/latest_electron_fluence.png',fof2Plot:'https://swc.nict.go.jp/data/latest/plots/latest_foF2.jpg',tecPlot:'https://swc.nict.go.jp/data/latest/plots/latest_tec.jpg',icaoMaps:'https://wasavies.nict.go.jp/WorldDoseIcao.html'};
function covers(records,p,step,panels=1){
 if(!records.length)return false;
 for(let t=Math.floor(p.start/step)*step;t<p.end;t+=step){
  const sub=records.filter(x=>x.start===t&&x.level!==null);
  if(new Set(sub.map(x=>x.panel??0)).size<panels)return false
 }
 return true
}
function combineIntervals(records,tag){
 let out=[];
 for(let r of records.filter(x=>x.level>0).sort((a,b)=>a.start-b.start)){
  let key=tag(r),existing=out.find(x=>x.key===key&&x.end>=r.start&&x.start<=r.end);
  if(existing){existing.start=Math.min(existing.start,r.start);existing.end=Math.max(existing.end,r.end)}else out.push({key,start:r.start,end:r.end});
 }
 return out.map(x=>x.key+'('+fmt(x.start)+'–'+fmt(x.end)+')').join('\n')
}
export function imagePhenomenon(data,p,key){
 const rec=data[key]?.data?.records||[],sub=rec.filter(x=>clip(x,p)),step=key==='kakioka'?3*H:H;
 let known=sub.filter(x=>x.level!==null),level=known.length?Math.max(...known.map(x=>x.level)):null,full=covers(sub,p,step);
 let detail=combineIntervals(sub,x=>key==='kakioka'?'K='+x.k:x.level===2?'Extreme':'High');
 if(!full&&!(level>0))level=null;
 if(level===null)return item(null,(data[key]?.error?'画像取得・読取エラー：'+data[key].error+'。':'画像の観測期間不足・速報未確定。')+(detail||''),urls[key]);
 return item(level,(detail||'画像上で基準超過なし')+(full?'':'／一部未確定・欠測（検出分のみ）'),urls[key],key==='kakioka'?{k:Math.max(...known.map(x=>x.k??0))}:{})
}
export function ionStorm(data,p,polarity){
 const keys=['fof2Plot','tecPlot'],all=keys.map(k=>(data[k]?.data?.records||[]).filter(x=>x.polarity===polarity&&clip(x,p)));
 const known=all.flat().filter(x=>x.level!==null);let lev=known.length?Math.max(...known.map(x=>x.level)):null;
 let full=covers(all[0],p,3*H,4)&&covers(all[1],p,3*H,5);
 if(!full&&!(lev>0))lev=null;
 let detail=combineIntervals(all.flat(),x=>x.region+' '+polarity+(x.level+1));
 return item(lev,detail?detail+(full?'':'／一部未確定・欠測'):lev===0?'両方のI-scale図で'+polarity+'2/3なし':'両方のI-scale図の時刻・表示を完全には確認できず'+keys.filter(k=>data[k]?.error).map(k=>'／'+k+': '+data[k].error).join(''),keys.map(k=>urls[k]).join(' | '))
}
export function dellinger(data,p){
 let records=dellingerEvents(data),events=records.filter(x=>!x.quiet&&clip(x,p)),cover=records.filter(x=>x.quiet).sort((a,b)=>a.start-b.start);let left=p.start;
 for(let x of cover)if(x.start<=left&&x.end>left)left=x.end;
 const img=data.ionograms?.data?.images||[];
 let levels=[],details=[];
 for(let e of events){
  let lv=e.weak?1:null;
  let xs=img.filter(x=>x.ok&&x.data.time>=e.start&&x.data.time<e.end),times=[...new Set(xs.map(x=>x.data.time))];
  for(let t of times){
   const a=xs.filter(x=>x.data.time===t);
   const black=a.filter(x=>x.data.echo==='no-trace'&&img.some(y=>y.ok&&y.data.site===x.data.site&&y.data.time>=t-30*M&&y.data.time<t&&(y.data.E||y.data.F)));
   if(a.length===4&&black.length===4&&e.regions.includes('日本各地'))lv=2;
   else if(lv!==2&&(black.length>0||a.some(x=>x.data.echo==='F-present'&&(e.regions.includes('日本各地')||e.regions.includes(x.data.region)))))lv=1;
  }
  levels.push(lv);details.push((e.regions.join('・')||'地点要確認')+'('+fmt(e.start)+'–'+fmt(e.end)+') '+(lv===2?'4地点E/Fブラックアウト':lv===1?'活発':'E/F判別要確認')+'\n'+xs.map(x=>x.url).join(' '));
 }
 let lev=levels.length?max(levels):left>=p.end?0:null;
 return item(lev,details.join('\n')|| (lev===0?'NICT日報：発生なし':'NICT日報の対象期間不足'),[...new Set([...events,...cover].filter(x=>clip(x,p)).map(x=>x.url))].join(' | ')||'https://swc.nict.go.jp/report/')
}
export function doseAt(data,p){
 const a=(data.icaoMaps?.data?.records||[]).filter(x=>clip(x,p));let lev=a.some(x=>x.level===2)?2:a.some(x=>x.level===1)?1:null;
 let end=p.start;for(let x of a.filter(x=>x.level===0).sort((a,b)=>a.start-b.start))if(x.start<=end&&x.end>end)end=x.end;
 if(lev===null&&end>=p.end)lev=0;
 return item(lev,lev===null?'WASAVIES ICAOしきい値マップの対象期間不足':lev===0?'WASAVIES日単位ICAOマップ：対象高度の色は水色':combineIntervals(a,x=>x.fl?'FL'+x.fl:'ICAO '+(x.level===2?'赤':'黄')),urls.icaoMaps)
}
