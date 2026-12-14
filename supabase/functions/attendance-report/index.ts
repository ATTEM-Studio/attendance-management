import { zipSync, strToU8 } from 'npm:fflate@0.8.2';
import { createClient } from '@supabase/supabase-js';

const H = {
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type',
  'Access-Control-Allow-Methods':'GET, OPTIONS',
};

const esc=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const col=(n:number)=>{let s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s};
const sc=(r:number,c:number,v:any,s=9)=>`<c r="${col(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
const nc=(r:number,c:number,v:any,s=8)=>`<c r="${col(c)}${r}" s="${s}" t="n"><v>${Number(v)||0}</v></c>`;
const rw=(r:number,c:string[],h?:number)=>`<row r="${r}"${h?` ht="${h}" customHeight="1"`:''}>${c.join('')}</row>`;
const fm=(n:any)=>{n=Math.max(0,Number(n)||0);return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`};
const ft=(v:any)=>!v?'':new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v));
const wd=(d:string)=>['일','월','화','수','목','금','토'][new Date(`${d}T00:00:00+09:00`).getDay()];
const sl=(a:any)=>a?.session_type==='extra'?`추가 근무 ${Math.max(1,Number(a.session_no||2)-1)}`:'기본 근무';
const workDays=(rows:any[])=>new Set(rows.filter(a=>a.clock_in).map(a=>a.work_date)).size;
const hm=(v:any)=>{const [h,m]=String(v||'').slice(0,5).split(':').map(Number);return Number.isFinite(h)&&Number.isFinite(m)?h*60+m:0};
const BASE_BREAK_MINUTES=60;
const scheduledSpanMinutes=(schedule:any)=>schedule?.scheduled_start&&schedule?.scheduled_end?Math.max(0,hm(schedule.scheduled_end)-hm(schedule.scheduled_start)):0;
const baseBreakMinutes=(schedule:any)=>schedule?.scheduled_start&&schedule?.scheduled_end?Math.min(BASE_BREAK_MINUTES,scheduledSpanMinutes(schedule)):0;
const reportBreakMinutes=(attendance:any,schedule:any)=>{
  if(attendance?.session_type==='extra')return Math.max(0,Number(attendance?.break_minutes)||0);
  if(schedule?.scheduled_start&&schedule?.scheduled_end)return baseBreakMinutes(schedule);
  return Math.max(0,Number(attendance?.break_minutes)||0);
};
const scheduledMinutes=(schedule:any)=>Math.max(0,scheduledSpanMinutes(schedule)-baseBreakMinutes(schedule));
const actualMinutes=(attendance:any,schedule:any=null)=>{
  if(!attendance?.clock_in)return 0;
  const gross=Math.max(0,Number(attendance?.work_minutes)||0);
  if(attendance?.session_type==='extra')return gross;
  return Math.max(0,gross-reportBreakMinutes(attendance,schedule));
};
const settlementMinutes=(attendance:any,schedule:any)=>{
  if(!attendance?.clock_in)return 0;
  if(attendance?.session_type==='extra')return actualMinutes(attendance,schedule);
  if(schedule?.scheduled_start&&schedule?.scheduled_end&&attendance?.clock_out)return scheduledMinutes(schedule);
  return actualMinutes(attendance,schedule);
};

const sheet=(rows:string[],merges:string[],widths:number[],freeze:number,dim:string,drawing=false)=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="${dim}"/><sheetViews><sheetView workbookViewId="0">${freeze?`<pane ySplit="${freeze-1}" topLeftCell="A${freeze}" activePane="bottomLeft" state="frozen"/>`:''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${merges.length?`<mergeCells count="${merges.length}">${merges.map(x=>`<mergeCell ref="${x}"/>`).join('')}</mergeCells>`:''}${drawing?'<drawing r:id="rId1"/>':''}<pageMargins left="0.22" right="0.22" top="0.35" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;L근태관리 보고서&amp;C페이지 &amp;P / &amp;N&amp;R시스템 출력</oddFooter></headerFooter></worksheet>`;

const pngBytes=(dataUrl:string)=>{const raw=String(dataUrl||'').replace(/^data:image\/png;base64,/,'');const bin=atob(raw);return Uint8Array.from(bin,c=>c.charCodeAt(0));};
const drawing=(employeeRel='rId1',adminRel='rId2')=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>11</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>5</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="1" name="근로자 서명"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${employeeRel}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln><a:noFill/></a:ln></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor><xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>11</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:to><xdr:col>13</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>5</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="2" name="관리자 서명"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${adminRel}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:ln><a:noFill/></a:ln></xdr:spPr></xdr:pic><xdr:clientData/></xdr:twoCellAnchor></xdr:wsDr>`;
const drawingRels=(employeeImage:string,adminImage:string)=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${employeeImage}"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${adminImage}"/></Relationships>`;


const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="5"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="18"/><color rgb="FF111827"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF1F2937"/><name val="Arial"/></font><font><b/><sz val="9"/><color rgb="FF5B6472"/><name val="Arial"/></font><font><b/><sz val="9"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1677FF"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF3FF"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F6F8"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF8F0"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFE1E5EA"/></left><right style="thin"><color rgb="FFE1E5EA"/></right><top style="thin"><color rgb="FFE1E5EA"/></top><bottom style="thin"><color rgb="FFE1E5EA"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="11"><xf/><xf fontId="1" applyFont="1"/><xf fontId="3" applyFont="1"/><xf fontId="3" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center"/></xf><xf fontId="2" borderId="1" applyFont="1" applyBorder="1"/><xf fontId="3" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center"/></xf><xf fontId="2" borderId="1" applyFont="1" applyBorder="1"><alignment horizontal="center"/></xf><xf fontId="4" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" wrapText="1"/></xf><xf borderId="1" applyBorder="1"><alignment horizontal="center"/></xf><xf borderId="1" applyBorder="1"/><xf fontId="2" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

function build(store:string,month:string,emps:any[],sched:any[],att:any[],signaturePack:{employee:Map<string,any>,admin:any}){
  const E=new Map(emps.map(e=>[e.id,e]));
  const S=new Map(sched.map(x=>[`${x.employee_id}|${x.work_date}`,x]));
  const attendanceByDay=new Map<string,any[]>();
  for(const a of att){
    const k=`${a.employee_id}|${a.work_date}`;
    const list=attendanceByDay.get(k)||[];
    list.push(a);
    attendanceByDay.set(k,list);
  }
  for(const list of attendanceByDay.values()) list.sort((a,b)=>Number(a.session_no||1)-Number(b.session_no||1));

  const keys=[...new Set([...S.keys(),...attendanceByDay.keys()])];
  const rec:any[]=[];
  for(const k of keys){
    const [employee_id,work_date]=k.split('|');
    const emp=E.get(employee_id);
    if(!emp) continue;
    const schedule=S.get(k)||null;
    const sessions=attendanceByDay.get(k)||[];
    if(!sessions.length){
      rec.push({employee_id,work_date,emp,schedule,attendance:null});
      continue;
    }
    for(const attendance of sessions){
      rec.push({employee_id,work_date,emp,schedule:attendance.session_type==='base'?schedule:null,attendance});
    }
  }
  rec.sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.emp.name.localeCompare(b.emp.name)||Number(a.attendance?.session_no||1)-Number(b.attendance?.session_no||1));

  const ids=new Set(rec.map(x=>x.employee_id));
  const rel=emps.filter(e=>ids.has(e.id)).sort((a,b)=>a.name.localeCompare(b.name));
  const sheets:string[]=[];
  const names=['통합 근태관리'];
  const areas:string[]=[];
  const titles:number[]=[];
  const drawingMeta:any[]=[];
  const tw=rec.reduce((n,x)=>n+settlementMinutes(x.attendance,x.schedule),0);
  const actualTw=rec.reduce((n,x)=>n+actualMinutes(x.attendance,x.schedule),0);
  const ov=att.reduce((n,a)=>n+(a.overtime_minutes||0),0);
  const overallWorkDays=new Set(att.filter(a=>a.clock_in).map(a=>`${a.employee_id}|${a.work_date}`)).size;

  let rows:string[]=[];
  rows.push(
    rw(1,[sc(1,1,'근태관리 월간 보고서',1)],30),
    rw(2,[sc(2,1,'휴게시간 제외 기준 · 기본근무=할당시간-휴게 60분 · 추가근무=실제시간',2)]),
    rw(4,[sc(4,1,'사업장',3),sc(4,2,store,4),sc(4,5,'대상기간',3),sc(4,6,month,4),sc(4,10,'출력일',3),sc(4,11,new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul'}).format(new Date()),4)]),
    rw(6,[sc(6,1,'근무 인원',5),nc(6,2,rel.length,6),sc(6,3,'총 근무일',5),nc(6,4,overallWorkDays,6),sc(6,5,'정산 근무시간',5),sc(6,6,fm(tw),6),sc(6,7,'지각',5),nc(6,8,att.filter(a=>a.late_minutes>0).length,6),sc(6,9,'조퇴',5),nc(6,10,att.filter(a=>a.early_leave_minutes>0).length,6),sc(6,11,'연장근무',5),sc(6,12,fm(ov),6)]),
    rw(8,['직원','직급','근무일','근무구간','정산 근무','지각','조퇴','연장'].map((v,i)=>sc(8,i+1,v,7)))
  );
  let r=9;
  for(const e of rel){
    const aa=att.filter(a=>a.employee_id===e.id);
    const er=rec.filter(x=>x.employee_id===e.id);
    rows.push(rw(r,[sc(r,1,e.name,9),sc(r,2,e.position,8),nc(r,3,workDays(aa),8),nc(r,4,aa.filter(a=>a.clock_in).length,8),sc(r,5,fm(er.reduce((n,x)=>n+settlementMinutes(x.attendance,x.schedule),0)),8),nc(r,6,aa.filter(a=>a.late_minutes>0).length,8),nc(r,7,aa.filter(a=>a.early_leave_minutes>0).length,8),sc(r,8,fm(aa.reduce((n,a)=>n+(a.overtime_minutes||0),0)),8)]));
    r++;
  }
  r++;
  const integratedHeader=r;
  rows.push(rw(r,['날짜','요일','직원','직급','근무 구분','할당 출근','할당 퇴근','실제 출근','실제 퇴근','실제 시간','정산 시간','지각','조퇴','연장'].map((v,i)=>sc(r,i+1,v,7)),24));
  r++;
  for(const x of rec){
    const a=x.attendance;
    const s=x.schedule||{};
    rows.push(rw(r,[
      sc(r,1,x.work_date,8),sc(r,2,wd(x.work_date),8),sc(r,3,x.emp.name,9),sc(r,4,x.emp.position,8),
      sc(r,5,a?sl(a):'기본 근무',8),sc(r,6,String(s.scheduled_start||'').slice(0,5),8),sc(r,7,String(s.scheduled_end||'').slice(0,5),8),
      sc(r,8,ft(a?.clock_in),8),sc(r,9,ft(a?.clock_out),8),sc(r,10,a?.clock_in?fm(actualMinutes(a,s)):'',8),sc(r,11,a?.clock_in?fm(settlementMinutes(a,s)):'',10),
      sc(r,12,a?.late_minutes||'',8),sc(r,13,a?.early_leave_minutes||'',8),sc(r,14,a?.overtime_minutes||'',8)
    ]));
    r++;
  }
  rows.push(rw(r,[sc(r,1,'합계',10),sc(r,10,fm(actualTw),10),sc(r,11,fm(tw),10),sc(r,12,String(att.reduce((n,a)=>n+(a.late_minutes||0),0)),10),sc(r,13,String(att.reduce((n,a)=>n+(a.early_leave_minutes||0),0)),10),sc(r,14,fm(ov),10)]));
  sheets.push(sheet(rows,['A1:N1',`A${r}:I${r}`],[11,6,11,10,12,10,10,11,11,10,10,7,7,9],integratedHeader,`A1:N${r}`));
  areas.push(`$A$1:$N${r}`);
  titles.push(integratedHeader);


  let personalNo=0;
  for(const e of rel){
    personalNo++;
    const name=`${e.name.replace(/[\\/?*\[\]:]/g,' ').slice(0,26)}_근태`.slice(0,31);
    names.push(name);
    const er=rec.filter(x=>x.employee_id===e.id);
    const aa=att.filter(a=>a.employee_id===e.id);
    const employeeSign=signaturePack.employee.get(e.id);
    const adminSign=signaturePack.admin;
    const totalBreak=er.reduce((n,x)=>n+(x.attendance?.clock_in?reportBreakMinutes(x.attendance,x.schedule):0),0);
    const actualTotal=er.reduce((n,x)=>n+actualMinutes(x.attendance,x.schedule),0);
    const settlementTotal=er.reduce((n,x)=>n+settlementMinutes(x.attendance,x.schedule),0);
    const staffDate=employeeSign?.signed_at?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul'}).format(new Date(employeeSign.signed_at)):'';
    const adminDate=adminSign?.signed_at?new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul'}).format(new Date(adminSign.signed_at)):'';
    rows=[
      rw(1,[sc(1,1,`${e.name} 개인 근태관리 기록 보고서`,1)],30),
      rw(2,[sc(2,1,'휴게시간 제외 기준 · 기본근무 휴게 60분 · 추가근무 입력 휴게 적용',2)]),
      rw(3,[sc(3,1,'사업장',3),sc(3,2,store,4),sc(3,4,'직원',3),sc(3,5,e.name,4),sc(3,7,'직급',3),sc(3,8,e.position,4),sc(3,10,'근로자 서명',3),sc(3,12,'관리자 서명',3)],22),
      rw(4,[sc(4,1,'대상기간',3),sc(4,2,month,4),sc(4,10,'',8),sc(4,11,'',8),sc(4,12,'',8),sc(4,13,'',8)],28),
      rw(5,[sc(5,10,'',8),sc(5,11,'',8),sc(5,12,'',8),sc(5,13,'',8)],28),
      rw(6,[sc(6,10,staffDate?`서명일 ${staffDate}`:'',2),sc(6,12,adminDate?`서명일 ${adminDate}`:'',2)]),
      rw(7,[sc(7,1,'근무일',5),nc(7,2,workDays(aa),6),sc(7,3,'근무구간',5),nc(7,4,aa.filter(a=>a.clock_in).length,6),sc(7,5,'휴게시간',5),sc(7,6,fm(totalBreak),6),sc(7,7,'정산 근무',5),sc(7,8,fm(settlementTotal),6),sc(7,9,'실제 기록',5),sc(7,10,fm(actualTotal),6),sc(7,11,'지각',5),nc(7,12,aa.filter(a=>a.late_minutes>0).length,6)]),
      rw(9,['날짜','요일','근무 구분','할당 근무','휴게시간','실제 출근','실제 퇴근','실제 시간','정산 시간','지각','조퇴','연장','비고'].map((v,i)=>sc(9,i+1,v,7)),24)
    ];
    r=10;
    for(const x of er){
      const a=x.attendance;
      const sch=x.schedule||{};
      const breakMinutes=a?.clock_in?reportBreakMinutes(a,sch):(sch.scheduled_start?baseBreakMinutes(sch):0);
      const note=!a?.clock_in?'미출근'
        :a?.session_type==='extra'?`추가 근무 · 휴게 ${breakMinutes}분 제외`
        :sch.scheduled_start?`기본 근무 · 휴게 ${breakMinutes}분 제외 후 할당시간 정산`
        :'기본 근무 · 실제시간 기준';
      rows.push(rw(r,[
        sc(r,1,x.work_date,8),sc(r,2,wd(x.work_date),8),sc(r,3,a?sl(a):'기본 근무',8),
        sc(r,4,sch.scheduled_start?`${String(sch.scheduled_start).slice(0,5)}–${String(sch.scheduled_end).slice(0,5)}`:'',8),
        sc(r,5,`${breakMinutes}분`,8),sc(r,6,ft(a?.clock_in),8),sc(r,7,ft(a?.clock_out),8),
        sc(r,8,a?.clock_in?fm(actualMinutes(a,sch)):'',8),sc(r,9,a?.clock_in?fm(settlementMinutes(a,sch)):'',10),
        sc(r,10,a?.late_minutes||'',8),sc(r,11,a?.early_leave_minutes||'',8),sc(r,12,a?.overtime_minutes||'',8),sc(r,13,note,8)
      ]));
      r++;
    }
    rows.push(rw(r,[sc(r,1,'월 합계',10),sc(r,5,fm(totalBreak),10),sc(r,8,fm(actualTotal),10),sc(r,9,fm(settlementTotal),10),sc(r,10,String(aa.reduce((n,a)=>n+(a.late_minutes||0),0)),10),sc(r,11,String(aa.reduce((n,a)=>n+(a.early_leave_minutes||0),0)),10),sc(r,12,fm(aa.reduce((n,a)=>n+(a.overtime_minutes||0),0)),10)]));
    const merges=['A1:M1','A2:I2','J3:K3','L3:M3','J6:K6','L6:M6',`A${r}:D${r}`];
    const sheetIndex=sheets.length+1;
    const drawingIndex=personalNo;
    const employeeImage=`signature-employee-${personalNo}.png`;
    const adminImage=`signature-admin-${personalNo}.png`;
    sheets.push(sheet(rows,merges,[11,6,12,16,10,10,10,10,10,7,7,8,20],9,`A1:M${r}`,true));
    areas.push(`$A$1:$M${r}`);
    titles.push(9);
    drawingMeta.push({sheetIndex,drawingIndex,employeeImage,adminImage,employeeSign,adminSign});
  }

  const wbs=names.map((n,i)=>`<sheet name="${esc(n)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('');
  const defs=names.map((n,i)=>`<definedName name="_xlnm.Print_Area" localSheetId="${i}">'${n.replaceAll("'","''")}'!${areas[i]}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${n.replaceAll("'","''")}'!$${titles[i]}:$${titles[i]}</definedName>`).join('');
  const wb=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${wbs}</sheets><definedNames>${defs}</definedNames></workbook>`;
  const drawingTypes=drawingMeta.map(meta=>`<Override PartName="/xl/drawings/drawing${meta.drawingIndex}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join('');
  const ct=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}${drawingTypes}</Types>`;
  const rels=`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const wrels=`<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const z:any={
    '[Content_Types].xml':strToU8(ct),
    '_rels/.rels':strToU8(rels),
    'xl/workbook.xml':strToU8(wb),
    'xl/_rels/workbook.xml.rels':strToU8(wrels),
    'xl/styles.xml':strToU8(styles),
  };
  sheets.forEach((x,i)=>z[`xl/worksheets/sheet${i+1}.xml`]=strToU8(x));
  for(const meta of drawingMeta){
    z[`xl/worksheets/_rels/sheet${meta.sheetIndex}.xml.rels`]=strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${meta.drawingIndex}.xml"/></Relationships>`);
    z[`xl/drawings/drawing${meta.drawingIndex}.xml`]=strToU8(drawing());
    z[`xl/drawings/_rels/drawing${meta.drawingIndex}.xml.rels`]=strToU8(drawingRels(meta.employeeImage,meta.adminImage));
    z[`xl/media/${meta.employeeImage}`]=pngBytes(meta.employeeSign.signature_data_url);
    z[`xl/media/${meta.adminImage}`]=pngBytes(meta.adminSign.signature_data_url);
  }
  return zipSync(z,{level:6});
}

const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const hex=(a:ArrayBuffer)=>[...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=(v:string)=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)).then(hex);
const stableRows=(rows:any[],keys:string[])=>rows.map((row:any)=>Object.fromEntries(keys.map((key)=>[key,row?.[key]??null]))).sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
const EMPLOYEE_SCHEDULE_KEYS=['employee_id','work_date','scheduled_start','scheduled_end','shift_type'];
const EMPLOYEE_ATTENDANCE_KEYS=['id','employee_id','work_date','session_no','session_type','clock_in','clock_out','break_minutes','work_minutes','late_minutes','early_leave_minutes','overtime_minutes','extra_reason_category','extra_reason_detail','extra_review_status','updated_at'];
const ADMIN_ATTENDANCE_KEYS=['id','employee_id','work_date','session_no','session_type','clock_in','clock_out','break_minutes','work_minutes','late_minutes','early_leave_minutes','overtime_minutes','extra_review_status','updated_at'];
async function admin(req:Request){
  const h=req.headers.get('authorization')||'';
  if(!h.startsWith('Bearer '))return null;
  const token_hash=await sha(h.slice(7).trim());
  const{data}=await db.from('app_sessions').select('role,expires_at').eq('token_hash',token_hash).eq('role','admin').gt('expires_at',new Date().toISOString()).maybeSingle();
  return data;
}
const js=(b:any,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...H,'Content-Type':'application/json; charset=utf-8'}});
function employeeSnapshotHash(employeeId:string,schedules:any[],extraSchedules:any[],attendance:any[]){
  const payload={
    schedules:stableRows(schedules.filter(r=>r.employee_id===employeeId),EMPLOYEE_SCHEDULE_KEYS),
    extraSchedules:stableRows(extraSchedules.filter(r=>r.employee_id===employeeId),EMPLOYEE_SCHEDULE_KEYS),
    attendance:stableRows(attendance.filter(r=>r.employee_id===employeeId),EMPLOYEE_ATTENDANCE_KEYS),
  };
  return sha(JSON.stringify(payload));
}
async function validateMonthlySignatures(month:string,schedules:any[],extraSchedules:any[],attendance:any[]){
  const employeeIds=[...new Set([...schedules,...extraSchedules,...attendance].map((r:any)=>r.employee_id).filter(Boolean))].sort();
  if(!employeeIds.length)return{error:'해당 월에 서명할 근태 기록이 없습니다.',status:409};
  const[{data:employeeSigns,error:e1},{data:adminSign,error:e2}]=await Promise.all([
    db.from('monthly_employee_signoffs').select('*').eq('month_key',month).in('employee_id',employeeIds),
    db.from('monthly_admin_signoffs').select('*').eq('month_key',month).maybeSingle(),
  ]);
  if(e1||e2)throw e1||e2;
  const signMap=new Map((employeeSigns||[]).map((row:any)=>[row.employee_id,row]));
  const employeeSignoffs:any[]=[];
  for(const employeeId of employeeIds){
    const record=signMap.get(employeeId);
    if(!record)return{error:'모든 근로자의 월말 확인 서명이 완료된 뒤 Excel을 출력할 수 있습니다.',status:409};
    const snapshotHash=await employeeSnapshotHash(employeeId,schedules,extraSchedules,attendance);
    if(record.snapshot_hash!==snapshotHash)return{error:'근태 기록 수정 후 재서명이 필요한 근로자가 있습니다. 월말 확인을 다시 완료해 주세요.',status:409};
    employeeSignoffs.push({employee_id:employeeId,valid:true,snapshot_hash:record.snapshot_hash,signed_at:record.signed_at});
  }
  if(!adminSign)return{error:'관리자 월 마감 서명을 완료한 뒤 Excel을 출력할 수 있습니다.',status:409};
  const adminPayload={
    schedules:stableRows(schedules,EMPLOYEE_SCHEDULE_KEYS),
    extraSchedules:stableRows(extraSchedules,EMPLOYEE_SCHEDULE_KEYS),
    attendance:stableRows(attendance,ADMIN_ATTENDANCE_KEYS),
    employeeSignoffs,
  };
  const adminHash=await sha(JSON.stringify(adminPayload));
  if(adminSign.snapshot_hash!==adminHash)return{error:'근태 기록 또는 근로자 서명이 변경되어 관리자 재서명이 필요합니다.',status:409};
  return{employee:signMap,admin:adminSign};
}

Deno.serve(async req=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:H});
  const u=new URL(req.url);
  if(u.searchParams.get('health')==='1')return js({ok:true,service:'attendance-report',version:4});
  if(req.method!=='GET')return js({error:'허용되지 않은 요청입니다.'},405);
  try{
    if(!await admin(req))return js({error:'관리자 로그인이 만료되었습니다. 다시 로그인해 주세요.'},401);
    const month=u.searchParams.get('month')||new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul'}).format(new Date()).slice(0,7);
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return js({error:'조회할 월 형식을 확인해 주세요.'},400);
    const[y,m]=month.split('-').map(Number);
    const lo=`${month}-01`;
    const d=new Date(Date.UTC(y,m,1));
    const hi=`${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}-01`;
    const[{data:set},{data:emps,error:e1},{data:sched,error:e2},{data:extraSched,error:e3},{data:att,error:e4}]=await Promise.all([
      db.from('app_settings').select('value').eq('key','store_name').single(),
      db.from('employees').select('id,name,position,active').order('name'),
      db.from('schedules').select('employee_id,work_date,scheduled_start,scheduled_end,shift_type').gte('work_date',lo).lt('work_date',hi).order('work_date'),
      db.from('extra_schedules').select('employee_id,work_date,scheduled_start,scheduled_end,shift_type').gte('work_date',lo).lt('work_date',hi).order('work_date'),
      db.from('attendance').select('id,employee_id,work_date,session_no,session_type,clock_in,clock_out,break_minutes,work_minutes,late_minutes,early_leave_minutes,overtime_minutes,extra_reason_category,extra_reason_detail,extra_review_status,updated_at').gte('work_date',lo).lt('work_date',hi).order('work_date').order('session_no'),
    ]);
    if(e1||e2||e3||e4)return js({error:'보고서 데이터를 불러오지 못했습니다.'},500);
    const signatures=await validateMonthlySignatures(month,sched||[],extraSched||[],att||[]);
    if('error' in signatures)return js({error:signatures.error},signatures.status);
    const store=set?.value||'근태관리 사업장';
    const bytes=build(store,month,emps||[],sched||[],att||[],signatures as {employee:Map<string,any>,admin:any});
    const name=`${store}_근태관리보고서_${month}.xlsx`;
    return new Response(bytes,{headers:{...H,'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(name)}`,'Cache-Control':'no-store'}});
  }catch(e){
    console.error(e);
    return js({error:'근태 보고서 생성 중 오류가 발생했습니다.'},500);
  }
});
