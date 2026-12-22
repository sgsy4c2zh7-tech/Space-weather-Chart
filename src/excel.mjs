import {template} from './chart-template.mjs';
const enc=new TextEncoder();
const xml=x=>String(x??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main', REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships', PACK='http://schemas.openxmlformats.org/package/2006/relationships';
const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const col=n=>{let s='';for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
export const label=x=>x===2?'非常に活発':x===1?'活発':x===0?'静穏':'要確認';
export const risk=x=>x===2?'高':x===1?'中':x===0?'低':'要確認';
const cell=(r,c,v,s=0,f=null)=>rawCell(col(c)+r,v,s+template.offset,f);
const rawCell=(ref,v,s=0,f=null)=>f!==null?'<c r="'+ref+'" s="'+s+'"'+(typeof v==='number'?'':' t="str"')+'><f>'+xml(f)+'</f><v>'+xml(v)+'</v></c>':typeof v==='number'?'<c r="'+ref+'" s="'+s+'"><v>'+v+'</v></c>':'<c r="'+ref+'" s="'+s+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
const row=(n,cells,h=19)=>'<row r="'+n+'" ht="'+h+'" customHeight="1">'+cells.join('')+'</row>';
const cols=(widths)=>'<cols>'+widths.map(([min,max,width])=>'<col min="'+min+'" max="'+max+'" width="'+width+'" customWidth="1"/>').join('')+'</cols>';
const merges=rs=>'<mergeCells count="'+rs.length+'">'+rs.map(r=>'<mergeCell ref="'+r+'"/>').join('')+'</mergeCells>';
const fill=rgb=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+rgb+'"/><bgColor indexed="64"/></patternFill></fill>';
const colors=['FFFFFF','233B50','DCE6ED','D4EED7','FFE67A','F5A0A0','E6E8EB','E9F2F7'];
const fonts='<fonts count="3"><font><sz val="10"/><name val="Meiryo"/></font><font><b/><sz val="10"/><name val="Meiryo"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="14"/><name val="Meiryo"/><color rgb="FF233B50"/></font></fonts>';
const xf=(font,fillId,align='center',wrap=true)=>'<xf numFmtId="0" fontId="'+font+'" fillId="'+fillId+'" borderId="1" xfId="0" applyAlignment="1" applyFill="1" applyFont="1" applyBorder="1"><alignment horizontal="'+align+'" vertical="center" wrapText="'+(wrap?1:0)+'"/></xf>';
const styles=head+'<styleSheet xmlns="'+NS+'">'+fonts+'<fills count="'+(colors.length+2)+'"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+colors.map(fill).join('')+'</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD6E0E8"/></left><right style="thin"><color rgb="FFD6E0E8"/></right><top style="thin"><color rgb="FFD6E0E8"/></top><bottom style="thin"><color rgb="FFD6E0E8"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="9">'+xf(0,0,'left')+xf(1,3)+xf(0,4)+xf(0,5)+xf(0,6)+xf(0,7)+xf(0,8)+xf(2,2,'left')+xf(0,9,'left')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="4">'+['D4EED7','FFE67A','F5A0A0','E6E8EB'].map(x=>'<dxf>'+fill(x)+'</dxf>').join('')+'</dxfs></styleSheet>';
const cstyle=v=>v===0?3:v===1?4:v===2?5:6;
const cf=(sq,first,values)=>'<conditionalFormatting sqref="'+sq+'">'+values.map((v,i)=>'<cfRule type="expression" dxfId="'+i+'" priority="'+(i+1)+'"><formula>'+xml(first+'="'+v+'"')+'</formula></cfRule>').join('')+'</conditionalFormatting>';
const sheet=(content,widths,{merge=[],format='',freeze='',notes=false}={})=>head+'<worksheet xmlns="'+NS+'" xmlns:r="'+REL+'"><sheetViews><sheetView showGridLines="0" workbookViewId="0">'+freeze+'</sheetView></sheetViews><sheetFormatPr defaultRowHeight="19"/>'+cols(widths)+'<sheetData>'+content.join('')+'</sheetData>'+(merge.length?merges(merge):'')+format+'<pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0.15" footer="0.15"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/>'+(notes?'<legacyDrawing r:id="rId2"/>':'')+'</worksheet>';
function formulaRisk(a,b){return 'IF(OR('+a+'="非常に活発",'+b+'="非常に活発"),"高",IF(OR('+a+'="要確認",'+b+'="要確認",'+a+'="",'+b+'=""),"要確認",IF(OR('+a+'="活発",'+b+'="活発"),"中","低")))'}
const single=a=>'IF('+a+'="非常に活発","高",IF('+a+'="活発","中",IF('+a+'="静穏","低","要確認")))';
function buildForm(c,index){let a=n=>c+n;switch(index){
 case 0:return 'IF('+a(9)+'="非常に活発","高",IF(OR('+a(9)+'="要確認",'+a(11)+'="要確認",'+a(9)+'="",'+a(11)+'=""),"要確認",IF(OR('+a(9)+'="活発",'+a(11)+'="非常に活発"),"中","低")))';
 case 1:return formulaRisk(a(23),a(10));
 case 2:return formulaRisk(a(5),a(10));
 case 3:return formulaRisk(a(22),a(10));
 case 4:return formulaRisk(a(7),a(8));
 case 5:return single(a(6));
 case 6:return single(a(8));
 case 7:return null;
}}
function commentsXML(notes){return head+'<comments xmlns="'+NS+'"><authors><author>SWIFT Weather Chart</author></authors><commentList>'+notes.map(n=>'<comment ref="'+n.ref+'" authorId="0"><text><t xml:space="preserve">'+xml(n.text)+'</t></text></comment>').join('')+'</commentList></comments>'}
function vml(notes){return '<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="1"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>'+notes.map((n,i)=>'<v:shape id="_x0000_s'+(1025+i)+'" type="#_x0000_t202" style="position:absolute;margin-left:80pt;margin-top:5pt;width:240pt;height:110pt;z-index:1;visibility:hidden" fillcolor="#ffffe1" o:insetmode="auto"><v:fill color2="#ffffe1"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"/></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>'+[n.c,15,n.r,4,n.c+3,15,n.r+5,4].join(', ')+'</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>'+n.r+'</x:Row><x:Column>'+n.c+'</x:Column></x:ClientData></v:shape>').join('')+'</xml>'}
const rel=(entries)=>head+'<Relationships xmlns="'+PACK+'">'+entries.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+REL+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
// Stored ZIP, CRC32, no runtime dependency. The generated file is ordinary macro-free XLSX.
function crc32(a){let c=0xffffffff;for(let b of a){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
function zip(files){let parts=[],central=[],offset=0;for(let [name,value] of Object.entries(files)){let n=enc.encode(name),d=enc.encode(value),crc=crc32(d);let l=new Uint8Array(30+n.length);let v=new DataView(l.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);l.set(n,30);parts.push(l,d);let c=new Uint8Array(46+n.length);v=new DataView(c.buffer);v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint32(16,crc,true);v.setUint32(20,d.length,true);v.setUint32(24,d.length,true);v.setUint16(28,n.length,true);v.setUint32(42,offset,true);c.set(n,46);central.push(c);offset+=l.length+d.length}
let len=central.reduce((a,b)=>a+b.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,len,true);v.setUint32(16,offset,true);let out=new Uint8Array(offset+len+22),i=0;for(let a of [...parts,...central,end]){out.set(a,i);i+=a.length}return out}
const cmp=levels=>levels.includes(2)?2:levels.includes(null)?null:Math.max(0,...levels);
const getCol=r=>r.replace(/\d/g,'');
const cnum=r=>[...getCol(r)].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
const rnum=r=>Number(r.replace(/[^0-9]/g,''));
const levelColor=v=>v===2?'high':v===1?'active':v===0?'quiet':'unknown';
const mergedRows=new Set([4,6,7,8,10,11,16,17,18,19]);
const dateSerial=d=>Date.parse(d+'T00:00:00Z')/86400000+25569;
function formulaFor(n,j){
 const c=col(j+4), f=j>=8, at=k=>(f&&mergedRows.has(k)?'L':c)+k;
 const sev=x=>'IF(OR('+x+'="非常に活発",'+x+'="非常に活発(1415含)"),2,IF(OR('+x+'="活発",'+x+'="活発(1415含)"),1,IF(OR('+x+'="静穏",'+x+'="緑"),0,-1)))';
 const join=(a,b)=>'IF(OR('+a+'=2,'+b+'=2),"高",IF(OR('+a+'=-1,'+b+'=-1),"要確認",IF(OR('+a+'=1,'+b+'=1),"中","低")))';
 const single=x=>'IF('+x+'=2,"高",IF('+x+'=1,"中",IF('+x+'=0,"低","要確認")))';
 const d=sev(at(9)),neg=sev(at(11)),rad=sev(at(5)),ip=sev(at(10));
 if(n===12)return join(d,'IF('+neg+'=2,1,IF('+neg+'=-1,-1,0))');
 if(n===13||n===14)return join(rad,ip);
 if(n===15){let radio=f?rad:'IF('+at(5)+'="非常に活発(1415含)",2,IF('+at(5)+'="活発(1415含)",1,IF('+at(5)+'="要確認",-1,0)))';return join(radio,ip)}
 if(n===16)return join(sev(at(7)),sev(at(8)));
 if(n===17)return single(sev(at(6)));
 if(n===18)return single(sev(at(8)));
 return null;
}
function forecastFormula(n,j){
 if(j<8)return null;
 const map=(cell,high,active)=>'IF('+cell+'="Lv.'+high+'","非常に活発",IF('+active.map(v=>cell+'="Lv.'+v+'"').reduce((a,b)=>a?'OR('+a+','+b+')':b,'')+',"活発",IF(OR('+cell+'="Lv.1",'+cell+'="Lv.2"),"静穏","要確認")))';
 if(n===4)return map('T4',4,[3]);
 if(n===5||n===9)return j===8||j===11?map('T4',4,[3]):'IF(OR(T4="Lv.1",T4="Lv.2",T4="Lv.3",T4="Lv.4"),"静穏","要確認")';
 if(n===7)return map('T6',4,[3]);
 if(n===8)return map('T5',5,[3,4]);
 if(n===10||n===11){
  const self=n,other=n===10?11:10;
  const x=(row)=>['I','J','K'].map(c=>c+row);
  let mag=['H8','I8','J8','K8'];
  let unk='OR('+[...mag,...x(self),...x(other)].map(c=>c+'="要確認"').join(',')+')';
  let disturbed='OR('+mag.map(c=>'OR('+c+'="活発",'+c+'="非常に活発")').join(',')+')';
  let selfQuiet='AND('+x(self).map(c=>c+'="静穏"').join(',')+')';
  let otherActive='OR('+x(other).map(c=>'OR('+c+'="活発",'+c+'="非常に活発")').join(',')+')';
  const severity='IF(T7="Lv.3","非常に活発","活発")';
  return 'IF(T7="Lv.1","静穏",IF(OR(T7="Lv.2",T7="Lv.3"),IF(OR(T5="Lv.3",T5="Lv.4",T5="Lv.5"),'+severity+',IF(OR(T5="Lv.1",T5="Lv.2"),IF('+disturbed+','+severity+',IF('+unk+',"要確認",IF(AND('+selfQuiet+','+otherActive+'),"静穏",'+severity+'))),"要確認")),"要確認"))';
 }
 return null;
}
function primary(m){
 let notes=[], rows=[], dataMap=new Map(), forecast=m.forecastLevels||{};
 const put=(ref,value,level=null,kind=null,formula=null,detail='')=>{dataMap.set(ref,{value,kind:kind||levelColor(level),formula});if(detail)notes.push({ref,r:rnum(ref)-1,c:cnum(ref)-1,text:detail})};
 const d=dateSerial(m.date);
 for(let j=0;j<13;j++){
  let c=col(j+4);
  if(j<5)put(c+'2',d-5+j,null,'plain',col(j+5)+'2-1');
  if(j===5)put('I2',d,null,'plain');
  if(j===8)put('L2',d,null,'plain','I2');
  if(j===10)put('N2',d+1,null,'plain','I2+1');
 }
 const forecastData=i=>{let items=m.rows[i].slice(8);return {level:cmp(items.map(x=>x.level)),detail:items.map((x,j)=>m.periods[j+8].sub+'：'+x.detail+'\n出典：'+x.source).join('\n')}};
 for(let i=0;i<8;i++)for(let j=0;j<13;j++){
   let n=i+4,merge=mergedRows.has(n)&&j>=8;if(merge&&j>8)continue;
   let x=merge?forecastData(i):m.rows[i][j],lev=x.level,v=label(lev),kind=levelColor(lev);
   if(n===4&&j<8&&lev>0&&x.count){v=(lev===2?'X':'M')+' 計'+x.count+'回';kind=lev===2?'xcount':'mcount'}
   if(n===5&&j<8&&lev>0&&x.radioGps===lev)v+='(1415含)';
   put(col(j+4)+n,v,lev,kind,forecastFormula(n,j),x.detail+(x.source?'\n出典：'+x.source:''));
 }
 for(let i=0;i<8;i++)for(let j=0;j<13;j++){
   let n=i+12,merge=mergedRows.has(n)&&j>=8;if(merge&&j>8)continue;
   let v=merge?cmp(m.impacts[i].slice(8)):m.impacts[i][j];
   let details=merge?m.periods.slice(8).map((p,k)=>p.sub+'：'+risk(m.impacts[i][k+8])).join('\n'):m.impactDetails?.[i]?.[j]||'';
   let f=formulaFor(n,j);
   if(n===15&&j<8&&m.rows[1][j].radioGps>0&&m.rows[1][j].radioGps!==m.rows[1][j].level)f=null;
   // Forecast risk cells reference merged input cells, but only if their formula agrees with complete-period coverage.
   put(col(j+4)+n,risk(v),v,null,f,details);
 }
 for(const [r,key] of [[4,'flare'],[5,'mag'],[6,'radiation'],[7,'istorm']])put('T'+r,forecast[key]?'Lv.'+forecast[key]:'要確認',null,'plain');
 put('B21',m.impacts.flat().includes(2)?'赤':m.impacts.flat().includes(null)?'要確認':'緑黄',null,'plain','IF(COUNTIF(D12:P19,"高")>0,"赤",IF(COUNTIF(D12:P19,"要確認")>0,"要確認","緑黄"))');
 for(const rr of template.rows){
  let cs=[];
  for(const [ref,sid,staticVal] of rr.cells){
   let item=dataMap.get(ref),cover=null;
   if(!item&&getCol(ref)>='M'&&getCol(ref)<='P'&&mergedRows.has(rr.n))cover=dataMap.get('L'+rr.n);
   let color=item?.kind||cover?.kind;
   let style=template.styleMap[sid+':'+color]??sid;
   if(item)cs.push(rawCell(ref,item.value,style,item.formula));
   else if(staticVal!==null)cs.push(rawCell(ref,staticVal,style));
   else cs.push('<c r="'+ref+'" s="'+style+'"/>');
  }
  const attrs=Object.entries(rr.attr).map(([k,v])=>k+'="'+xml(v)+'"').join(' ');
  rows.push('<row '+attrs+'>'+cs.join('')+'</row>');
 }
 let pri=0;const rule=(f,id)=>'<cfRule type="expression" dxfId="'+id+'" priority="'+(++pri)+'" stopIfTrue="1"><formula>'+xml(f)+'</formula></cfRule>';
 const format=(range,a,isFlare=false)=>'<conditionalFormatting sqref="'+range+'">'+(isFlare?rule('LEFT('+a+',1)="X"',5)+rule('LEFT('+a+',1)="M"',4):'')+rule('OR('+a+'="非常に活発",'+a+'="非常に活発(1415含)",'+a+'="高",'+a+'="赤")',2)+rule('OR('+a+'="活発",'+a+'="活発(1415含)",'+a+'="中",'+a+'="黄")',1)+rule('OR('+a+'="静穏",'+a+'="低",'+a+'="緑")',0)+rule(a+'="要確認"',3)+'</conditionalFormatting>';
 let fm=format('D4:K4','D4',true)+format('D5:K19','D5');
 for(let n=4;n<=19;n++)fm+=mergedRows.has(n)?format('L'+n+':P'+n,'$L$'+n):format('L'+n+':P'+n,'L'+n);
 let colxml='<cols>'+template.columns.map(c=>'<col '+Object.entries(c).map(([k,v])=>k+'="'+xml(v)+'"').join(' ')+'/>').join('')+'</cols>';
 let s=head+'<worksheet xmlns="'+NS+'" xmlns:r="'+REL+'"><sheetViews><sheetView tabSelected="1" zoomScale="85" zoomScaleNormal="85" workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>'+colxml+'<sheetData>'+rows.join('')+'</sheetData>'+merges(template.merges)+fm+'<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait"/><legacyDrawing r:id="rId2"/></worksheet>';
 return {s,notes};
}
export function makeXlsx(m){
 let {s:s1,notes}=primary(m);
 let dr=[row(1,[cell(1,1,'判定根拠（観測・予報の出典）',7)],25),row(2,[cell(2,1,'基準日 '+m.date+'  ／  すべて日本時間',8)],24),row(3,['区分','日付','時間帯','現象','判定','根拠・観測情報','出典URL'].map((v,i)=>cell(3,i+1,v,1)),24)];
 let nr=4;for(let i=0;i<m.rows.length;i++)for(let j=0;j<m.periods.length;j++){let p=m.periods[j],x=m.rows[i][j],n=nr++;dr.push(row(n,[cell(n,1,p.forecast?'予報':'現況'),cell(n,2,p.label),cell(n,3,p.sub),cell(n,4,m.names[i]),cell(n,5,label(x.level),cstyle(x.level)),cell(n,6,x.detail),cell(n,7,x.source)],Math.min(96,Math.max(30,Math.ceil(x.detail.length/65)*17))))}
 let s2=sheet(dr,[[1,3,12],[4,4,32],[5,5,14],[6,6,85],[7,7,65]],{merge:['A1:G1','A2:G2'],freeze:'<pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/>'});
 let sr=[row(1,[cell(1,1,'データ取得状況',7)],26),row(2,['データ','取得','更新情報','URL','注意・エラー'].map((v,i)=>cell(2,i+1,v,1)),24)];m.sources.forEach((s,i)=>{let n=i+3;sr.push(row(n,[cell(n,1,s.key),cell(n,2,s.ok?'取得':'未取得',s.ok?3:6),cell(n,3,s.updated),cell(n,4,s.url),cell(n,5,s.error)],32))});
 let s3=sheet(sr,[[1,1,23],[2,2,14],[3,3,28],[4,4,85],[5,5,60]],{merge:['A1:E1']});
 const content=head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+[1,2,3].map(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'<Override PartName="/xl/comments1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/></Types>';
 const wb=head+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+['【定型】影響度チャート','判定根拠','取得状況'].map((n,i)=>'<sheet name="'+n+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><calcPr calcMode="autoNoTable" fullCalcOnLoad="1" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>';
 return zip({'[Content_Types].xml':content,'_rels/.rels':rel([['rId1','officeDocument','xl/workbook.xml']]),'xl/workbook.xml':wb,'xl/_rels/workbook.xml.rels':rel([['rId1','worksheet','worksheets/sheet1.xml'],['rId2','worksheet','worksheets/sheet2.xml'],['rId3','worksheet','worksheets/sheet3.xml'],['rId4','styles','styles.xml'],['rId5','theme','theme/theme1.xml']]),'xl/styles.xml':template.styles,'xl/theme/theme1.xml':template.theme,'xl/worksheets/sheet1.xml':s1,'xl/worksheets/sheet2.xml':s2,'xl/worksheets/sheet3.xml':s3,'xl/worksheets/_rels/sheet1.xml.rels':rel([['rId1','comments','../comments1.xml'],['rId2','vmlDrawing','../drawings/vmlDrawing1.vml']]),'xl/comments1.xml':commentsXML(notes),'xl/drawings/vmlDrawing1.vml':vml(notes)})
}
