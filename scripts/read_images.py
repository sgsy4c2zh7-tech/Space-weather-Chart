"""Read the public NICT source plots directly via HTTPS, with geometry and timestamp checks.
No image/OCR content is uploaded to third parties. Nonconforming layouts fail closed.
"""
import argparse, concurrent.futures as cf, datetime as dt, hashlib, io, json, os, re, subprocess, sys, threading, urllib.request
from pathlib import Path
import numpy as np
from PIL import Image
UTC=dt.timezone.utc; JST=dt.timezone(dt.timedelta(hours=9)); H=dt.timedelta(hours=1); DAY=dt.timedelta(days=1)
PLOT='https://swc.nict.go.jp/data/latest/plots/'
URLS={'kakioka':PLOT+'latest_kakioka_kindex.png','electronPlot':PLOT+'latest_electron_fluence.png','fof2Plot':PLOT+'latest_foF2.jpg','tecPlot':PLOT+'latest_tec.jpg'}
SITE={'VP2WK':'北日本','VP2TO':'東日本','VP2YG':'西日本','VP2OK':'南西諸島'}
def iso(t):return t.astimezone(UTC).isoformat().replace('+00:00','Z')
def stamp(t):return int(t.timestamp()*1000)
def downdate(a):return a.replace(hour=0,minute=0,second=0,microsecond=0)
def get(url):
 req=urllib.request.Request(url,headers={'User-Agent':'SWIFT-CHART/2.0 (public space weather chart)','Accept':'image/png,image/jpeg,text/html,*/*'})
 with urllib.request.urlopen(req,timeout=20) as r:
  b=r.read(12_000_001)
  if len(b)>12_000_000:raise ValueError('image too large')
  return b
def fetch_image(url):
 b=get(url);im=Image.open(io.BytesIO(b));im.load()
 if im.width*im.height>10_000_000:raise ValueError('image dimensions')
 return im.convert('RGB'), hashlib.sha256(b).hexdigest()
_OCR_SLOTS=threading.BoundedSemaphore(2)
def ocr(im,psm=7,whitelist=None):
 buf=io.BytesIO();im.save(buf,format='PNG')
 cmd=['tesseract','stdin','stdout','--psm',str(psm)]+(['-c','tessedit_char_whitelist='+whitelist] if whitelist else [])
 # On shared runners, avoid several multi-threaded Tesseract processes competing for CPU.
 env={**os.environ,'OMP_THREAD_LIMIT':'1','OMP_NUM_THREADS':'1'}
 with _OCR_SLOTS:
  try:r=subprocess.run(cmd,input=buf.getvalue(),capture_output=True,timeout=45,env=env,check=True)
  except subprocess.TimeoutExpired:r=subprocess.run(cmd,input=buf.getvalue(),capture_output=True,timeout=75,env=env,check=True)
 return r.stdout.decode(errors='replace').strip()
def entry(t,step,level,**extra):return dict(start=stamp(t),end=stamp(t+step),level=level,**extra)
def record(url,im,h,data):return dict(ok=True,url=url,data=dict(**data,sha256=h,imageSize=list(im.size)))
def fail(url,e):return dict(ok=False,url=url,data=None,error=str(e)[:220])
def last_update(im):
 text=ocr(im.crop((940,335,1180,420)),6)
 m=re.search(r'(20\d\d)[/.-](\d\d)[/.-](\d\d)\s+(\d\d):(\d\d)',text)
 if not m:raise ValueError('更新日時OCR失敗: '+text)
 return dt.datetime(*map(int,m.groups()),tzinfo=UTC)
def fresh(update,cut):
 if abs((update-cut).total_seconds())>36*3600:raise ValueError('画像日付が対象基準日と異なる: '+iso(update))
def read_k(im,cut):
 if im.size!=(1181,472):raise ValueError('柿岡K画像サイズ変更')
 text=ocr(im.crop((230,5,900,46)))
 m=re.search(r'(20\d\d/\d\d/\d\d)\s*[-–]\s*(20\d\d/\d\d/\d\d)',text)
 if not m or 'Kakioka' not in text:raise ValueError('柿岡Kの軸の確認に失敗: '+text)
 start=dt.datetime.strptime(m[1],'%Y/%m/%d').replace(tzinfo=UTC);end=dt.datetime.strptime(m[2],'%Y/%m/%d').replace(tzinfo=UTC)
 if end-start!=6*DAY:raise ValueError('Kの7日軸ではない')
 update=last_update(im);fresh(update,cut)
 a=np.array(im,dtype=np.int16);rows=[]
 for i in range(56):
  t=start+i*3*H
  if t+3*H>cut:continue
  x=round(142+(i+.5)*803/56)
  p=a[48:379,x-2:x+3,:];r,g,b=p[:,:,0],p[:,:,1],p[:,:,2]
  mask=(np.max(p,axis=2)-np.min(p,axis=2)>70)&(np.mean(p,axis=2)<230)
  ys=np.where(np.sum(mask,axis=1)>=3)[0]
  if len(ys)<4:rows.append(entry(t,3*H,None,k=None));continue
  top=ys[0]+48;k=round((371-top)/36)
  if not 0<=k<=9 or abs((371-top)/36-k)>.2:rows.append(entry(t,3*H,None,k=None));continue
  rows.append(entry(t,3*H,2 if k>=7 else 1 if k>=5 else 0,k=k))
 return dict(update=iso(update),records=rows,method='柿岡K画像：3時間ごと・着色確定バーのみ')
def read_e(im,cut):
 if im.size!=(1181,472):raise ValueError('電子フルエンス画像サイズ変更')
 if 'electron 24-h fluences' not in ocr(im.crop((285,0,950,47))):raise ValueError('電子フルエンス画像タイトル違い')
 update=last_update(im);fresh(update,cut);start=downdate(update)-6*DAY
 a=np.array(im,dtype=np.int16);rows=[]
 for i in range(168):
  t=start+i*H
  if t+H>cut:continue
  xa=round(177+i*815/168);xb=round(177+(i+1)*815/168)
  p=a[49:378,xa:xb,:];r,g,b=p[:,:,0],p[:,:,1],p[:,:,2]
  # Plot uses blue primary / magenta secondary. Grey is unconfirmed, never quiet.
  # Overlap blends blue and magenta; identify each satellite from color pixels.
  blue=(b-r>45)&(b>g+20)&(b>125)
  pink=(r-g>70)&(r-b>40)&(r>140)
  y1=np.where(blue.sum(axis=1)>=1)[0];y2=np.where(pink.sum(axis=1)>=1)[0]
  def lev(ys):
   if len(ys)<4:return None
   top=int(ys[0])+49
   return 2 if top<=121 else 1 if top<=192 else 0
  ls=[lev(y1),lev(y2)];level=2 if 2 in ls else (None if None in ls else max(ls))
  rows.append(entry(t,H,level,primary=ls[0],secondary=ls[1]))
 return dict(update=iso(update),records=rows,method='NICT 24hフルエンス図：High 3.8e8、Extreme 3.8e9、両衛星の確定色')
MONTH={m.lower():i for i,m in enumerate(['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],1)}
def ion_axis(im,cut):
 title=ocr(im.crop((130,0,1980,74)))
 m=re.search(r'([A-Za-z]{3})\s+(\d{1,2})\s*[-–]\s*([A-Za-z]{3})\s+(\d{1,2}),?\s*(20\d\d)',title)
 if not m:raise ValueError('電離圏画像の日付OCR失敗: '+title)
 end=dt.datetime(int(m[5]),MONTH[m[3].lower()],int(m[4]),tzinfo=UTC)
 start=end-5*DAY
 if start.month!=MONTH[m[1].lower()] or start.day!=int(m[2]):raise ValueError('電離圏の6日軸が不一致')
 fresh(end+12*H,cut);return start
def groups(xs,maxgap=2):
 out=[]
 for x in xs:
  if not out or x-out[-1][-1]>maxgap:out.append([int(x)])
  else:out[-1].append(int(x))
 return out
def read_ion(im,cut,kind):
 if im.size!=(2203,1572):raise ValueError('電離圏画像サイズ変更')
 start=ion_axis(im,cut);a=np.array(im,dtype=np.int16)
 panels=[(138,453),(458,774),(779,1094),(1099,1415)] if kind=='fof2Plot' else [(128,382),(387,640),(645,898),(903,1157),(1162,1415)]
 regions=['北日本','東日本','西日本','南西諸島'] if kind=='fof2Plot' else ['北日本','北日本','東日本','西日本','南西諸島']
 x0,x1=176,1874;records=[];events=[]
 for idx,((y0,y1),region) in enumerate(zip(panels,regions)):
  p=a[y0:y1,x0:x1];r,g,b=p[:,:,0],p[:,:,1],p[:,:,2]
  red=(r>140)&(r-g>50)&(r-b>45);blue=(b>90)&(b-r>30)&(b-g>12)
  # A labelled I-scale interval has two full-height colored vertical edges.
  panelEvents=[];ambiguous=False
  for pol,mask in [('IP',red),('IN',blue)]:
   lines=groups(np.where(mask.sum(axis=0)>(y1-y0)*.55)[0])
   if len(lines)%2:ambiguous=True;continue
   for A,B in zip(lines[::2],lines[1::2]):
    l=int(np.mean(A));rr=int(np.mean(B))
    if rr-l<3:ambiguous=True;continue
    cx=(l+rr)//2+x0;left=max(x0,cx-75);right=min(x1,cx+76)
    # Number 2/3 is printed between the edges above the trace.
    # Isolate the colored severity digit from the I/underscript label and vertical edge.
    reads=[]
    for lo,hi in [(cx+0,cx+45),(cx-10,cx+55)]:
     sub=mask[13:56,max(0,lo-x0):min(x1-x0,hi-x0)].copy()
     if sub.size==0:continue
     sub[:,sub.mean(axis=0)>.85]=False
     num=Image.fromarray((255-sub*255).astype('uint8')).resize((sub.shape[1]*4,sub.shape[0]*4))
     reads.append(ocr(num,10,'23'))
    digits=[x for x in reads if x in ('2','3')]
    level=int(digits[0])-1 if digits and len(set(digits))==1 else None
    text='/'.join(reads)
    ta=start+dt.timedelta(hours=l/(x1-x0)*144);tb=start+dt.timedelta(hours=rr/(x1-x0)*144)
    # Source procedure expands to enclosing 3h JST boundaries.
    ia=int(ta.timestamp()//10800)*10800;ib=int(np.ceil(tb.timestamp()/10800))*10800
    ev=dict(start=ia*1000,end=ib*1000,level=level,region=region,polarity=pol,label=pol+str(level+1) if level else pol+'?',panel=idx+1,ocr=text)
    panelEvents.append(ev);events.append(ev)
   # No observed red trace = data missing, not quiet.
  for i in range(48):
   t=start+i*3*H
   if t+3*H>cut:continue
   l=int(i*1698/48);rr=int((i+1)*1698/48)
   observed=red[:,l:rr].any(axis=0).mean()>.45
   for pol in ['IP','IN']:
    ev=[e for e in panelEvents if e['polarity']==pol and e['start']<stamp(t+3*H) and e['end']>stamp(t)]
    levs=[e['level'] for e in ev];lv=2 if 2 in levs else None if (not observed or ambiguous or None in levs) else max(levs,default=0)
    records.append(entry(t,3*H,lv,region=region,polarity=pol,panel=idx+1))
 return dict(update=iso(cut),records=records,events=events,method='NICT I-scale図：色付き境界とラベルOCR、3時間枠へ拡張')
def ionogram_url(site,t):
 s=t.astimezone(JST).strftime('%Y%m%d%H%M%S')
 return f'https://wdc.nict.go.jp/Ionosphere/ionog/ionogram/vipir_pool/{site}/{site}_{s}.png'
def read_ionogram(site,t):
 url=ionogram_url(site,t)
 try:
  try:im,h=fetch_image(url)
  except Exception:
   sc={'VP2WK':'WK546','VP2TO':'TO536','VP2YG':'YG431','VP2OK':'OK426'}[site]
   st=t.astimezone(JST)
   url=f'https://wdc-cloud.nict.go.jp/Ionosphere/archive/iono-10C/{st:%Y%m}/{st:%d}/{sc}_{st:%Y%m%d%H%M%S}.png'
   im,h=fetch_image(url)
  a=np.array(im,dtype=np.int16)
  if im.size!=(738,500):raise ValueError('未検証のイオノグラム画像サイズ '+str(im.size))
  # The NICT VIPIR viewer draws the raw bitmap at (60,40); 100px = 100km.
  # Height 200 km is raw y=300. Exclude the lowest 30km and image margins.
  r,g,b=a[:,:,0],a[:,:,1],a[:,:,2]
  bright=(r>135)&(g>60)&(b<120)&(r+g>240)
  def echo(mask):
   cols=mask.sum(axis=0)>=2
   return any(len(g)>=10 for g in groups(np.where(cols)[0],maxgap=3)) and int(mask.sum())>70
  E=echo(bright[302:470,18:650]);F=echo(bright[15:298,18:650])
  # A dark, empty or corrupt image must never be labelled complete blackout.
  # In a report-confirmed event, an independently functioning image has a nontrivial noise floor.
  noise=(a[15:470,18:650].std()>3 and np.unique(a[15:470:5,18:650:5,1]).size>12)
  state='F-present' if F else 'E-present' if E else 'no-trace' if noise else 'uncertain'
  return record(url,im,h,dict(time=stamp(t),site=site,region=SITE[site],E=bool(E),F=bool(F),echo=state,method='原画像、E<200km/F>=200kmの連続強エコーを判読。黒画面だけでは欠測扱い'))
 except Exception as e:return fail(url,e)
def read_dose(cut):
 page='https://wasavies.nict.go.jp/WorldDoseIcao.html'
 try:
  html=get(page).decode('utf8','replace')
  normal=bool(re.search(r'pagemode\s*=\s*["\']normal',html))
  flare=bool(re.search(r'pagemode\s*=\s*["\']flare',html))
  if not (normal or flare):raise ValueError('ICAOページのモードが不明')
  # Source site selects daily GCR maps in normal mode, 5-minute GLE maps in event mode.
  times=[None]
  if flare:
   def parse_js(fn,prefix):
    js=get('https://wasavies.nict.go.jp/'+fn).decode(); vals=[]
    for key in ['year','month','day','hour','minute']:
     m=re.search(prefix+'_'+key+r'\s*=\s*(\d+)',js)
     if not m:raise ValueError('GLE時刻の取得失敗')
     vals.append(int(m[1]))
    return dt.datetime(*vals,tzinfo=UTC)
   start=parse_js('GLEstart.js','start');end=min(parse_js('GLEend.js','end'),cut.astimezone(UTC))
   start=max(start,(cut-6*DAY).astimezone(UTC))
   times=[];t=start
   while t<=end and len(times)<24:
    times.append(t);t+=dt.timedelta(minutes=5)
  def one(arg):
   fl,t=arg
   file=f'GCR.{fl}.rel.png' if t is None else f'{t:%Y%m%d%H%M}-GLE.{fl}.rel.png'
   u='https://wasavies.nict.go.jp/slides/WorldDoseIcao2/'+file
   try:
    im,h=fetch_image(u)
    if im.size!=(1060,586):raise ValueError('ICAO地図のサイズ変更')
    text=ocr(im.crop((200,0,870,43)));m=re.search(r'(20\d\d)[/.-](\d\d)[/.-](\d\d)\s+(\d\d):(\d\d)\s*UTC\s*[FE]L\s*(\d+)',text)
    if not m or int(m[6])!=fl:raise ValueError('ICAO地図の日付・高度OCR失敗: '+text)
    at=dt.datetime(*map(int,m.groups()[:5]),tzinfo=UTC)
    if t and abs((at-t).total_seconds())>300:raise ValueError('GLE地図時刻不一致')
    if not t:fresh(at,cut)
    # Longitude 123..146E / latitude 24..46N on the source map.
    p=np.array(im.crop((858,169,920,230)),dtype=np.int16);r,g,b=p[:,:,0],p[:,:,1],p[:,:,2]
    red=(r>200)&(g<90)&(b<90);yellow=(r>200)&(g>180)&(b<90);cyan=(g-r>75)&(b-r>75)&(abs(g-b)<30)
    level=2 if red.mean()>.015 else 1 if fl<=460 and yellow.mean()>.015 else 0 if cyan.mean()>.75 or (fl>460 and (cyan|yellow).mean()>.75) else None
    return dict(fl=fl,url=u,sha256=h,update=iso(at),level=level)
   except Exception as e:return dict(fl=fl,url=u,level=None,error=str(e)[:120])
  maps=[];records=[]
  # Bound requests per run; if maps exceed available time, missing slices are marked unknown.
  for t in times:
   with cf.ThreadPoolExecutor(max_workers=8) as ex:res=list(ex.map(one,[(fl,t) for fl in range(250,581,30)]))
   maps.extend(res);levs=[m['level'] for m in res]
   if 2 in levs:level=2
   elif 1 in levs:level=1
   elif None in levs:level=None
   else:level=0
   valid=[m for m in res if m.get('update')]
   if valid:
    at=dt.datetime.fromisoformat(valid[0]['update'].replace('Z','+00:00'))
    if t is None:
     # NICT explicitly displays one-day normal-mode map; valid only for its stated UTC date up to cutoff.
     at=downdate(at);step=min(DAY,cut.astimezone(UTC)-at)
    else:step=dt.timedelta(minutes=5)
    if step.total_seconds()>0:records.append(entry(at,step,level,fl=','.join(str(m['fl']) for m in res if m['level'] in (1,2))))
  return dict(ok=any(m.get('sha256') for m in maps),url=page,data=dict(records=records,maps=maps,method='WASAVIES ICAOしきい値地図：赤80µSv/h、黄30µSv/h、水色。FL250〜580。'),error='' if all(m.get('sha256') for m in maps) else '一部高度/時刻のマップ取得不可')
 except Exception as e:return fail(page,e)
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--date',required=True);ap.add_argument('--fixtures');args=ap.parse_args()
 cut=dt.datetime.fromisoformat(args.date+'T15:00:00+09:00')
 try:request=json.load(sys.stdin)
 except Exception:request={}
 def one(k):
  url=URLS[k]
  try:
   if args.fixtures:
    file=Path(args.fixtures)/{'kakioka':'k.png','electronPlot':'e.png','fof2Plot':'f2.jpg','tecPlot':'tec.jpg'}[k];b=file.read_bytes();im=Image.open(io.BytesIO(b)).convert('RGB');h=hashlib.sha256(b).hexdigest()
   else:im,h=fetch_image(url)
   value=read_k(im,cut) if k=='kakioka' else read_e(im,cut) if k=='electronPlot' else read_ion(im,cut,k)
   return k,record(url,im,h,value)
  except Exception as e:return k,fail(url,e)
 with cf.ThreadPoolExecutor(max_workers=5) as ex:
  future=ex.submit(read_dose,cut) if not args.fixtures else None
  out=dict(ex.map(one,URLS))
  if future:out['icaoMaps']=future.result()
 # Only ambiguous/positive NICT daily Dellinger events trigger four-station image retrieval.
 times=sorted(set(request.get('ionogramTimes',[])),reverse=True)[:48]
 if times:
  tasks=[(site,dt.datetime.fromtimestamp(ms/1000,UTC)) for ms in times for site in SITE]
  with cf.ThreadPoolExecutor(max_workers=8) as ex:results=list(ex.map(lambda x:read_ionogram(*x),tasks))
  out['ionograms']=dict(ok=any(r['ok'] for r in results),url='https://wdc.nict.go.jp/Ionosphere/archive/ionog_viewer/index.html',data=dict(images=results),error='' if all(r['ok'] for r in results) else '一部画像なし、判定保留')
 print(json.dumps(out,ensure_ascii=False))
if __name__=='__main__':main()
