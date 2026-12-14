/* Monthly attendance review + handwritten signoff */
const SIGNOFF_BASE='https://ndczsguqlwyiuqvsmvcb.supabase.co/functions/v1/attendance-signoff';
const SIGNOFF_START_MONTH='2026-12';
const BASE_REPORT_BREAK_MINUTES=60;
api.monthlySignoffStatus=(token,month)=>externalRequest(SIGNOFF_BASE,{method:'POST',token,body:{action:'status',month}});
api.monthlySignoffStaff=(token,payload)=>externalRequest(SIGNOFF_BASE,{method:'POST',token,body:{action:'sign_staff',...payload}});
api.monthlySignoffAdmin=(token,payload)=>externalRequest(SIGNOFF_BASE,{method:'POST',token,body:{action:'sign_admin',...payload}});

let monthlySignoffChecking=false;
let monthlySignoffStatusCache=new Map();

function signoffPrevMonth(value){
  const [y,m]=String(value).split('-').map(Number);
  const d=new Date(Date.UTC(y,m-2,1));
  return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0');
}
function signoffDaysRemaining(date=kstDate()){
  const [y,m,d]=date.split('-').map(Number);
  return new Date(Date.UTC(y,m,0)).getUTCDate()-d;
}
async function getSignoffStatus(month,{force=false}={}){
  const key=(session?.role||'')+'|'+(session?.employeeId||'admin')+'|'+month;
  if(!force&&monthlySignoffStatusCache.has(key))return monthlySignoffStatusCache.get(key);
  const result=await api.monthlySignoffStatus(session.token,month);
  monthlySignoffStatusCache.set(key,result);
  return result;
}
function clearSignoffStatus(month=''){
  for(const key of [...monthlySignoffStatusCache.keys()]) if(!month||key.endsWith('|'+month)) monthlySignoffStatusCache.delete(key);
}
async function requiredStaffSignoff(){
  if(session?.role!=='staff')return null;
  const current=currentMonth();
  const previous=signoffPrevMonth(current);
  if(previous>=SIGNOFF_START_MONTH){
    const prev=await getSignoffStatus(previous);
    if(prev.required&&!prev.valid)return{month:previous,status:prev,rollover:true};
  }
  if(current>=SIGNOFF_START_MONTH&&signoffDaysRemaining()<=2){
    const now=await getSignoffStatus(current);
    if(now.required&&!now.valid)return{month:current,status:now,rollover:false};
  }
  return null;
}
function signoffAttendanceRows(data,employeeId){
  const schedules=(data?.schedules||[]).filter(r=>r.employeeId===employeeId);
  const scheduleMap=new Map(schedules.map(r=>[r.workDate,r]));
  const attendance=(data?.attendance||[]).filter(r=>r.employeeId===employeeId).slice().sort((a,b)=>a.workDate.localeCompare(b.workDate)||Number(a.sessionNo||1)-Number(b.sessionNo||1));
  const dates=[...new Set([...schedules.map(r=>r.workDate),...attendance.map(r=>r.workDate)])].sort();
  const rows=[];
  for(const date of dates){
    const sessions=attendance.filter(r=>r.workDate===date);
    if(!sessions.length){rows.push({date,schedule:scheduleMap.get(date)||null,attendance:null});continue;}
    for(const a of sessions)rows.push({date,schedule:a.sessionType==='base'?scheduleMap.get(date)||null:null,attendance:a});
  }
  return rows;
}
function signoffBreakMinutes(row){
  if(!row?.attendance?.clockIn)return '';
  if(row.attendance.sessionType==='extra')return Number(row.attendance.breakMinutes||0);
  return row.schedule?BASE_REPORT_BREAK_MINUTES:0;
}
function signoffNetMinutes(row){
  if(!row?.attendance?.clockIn)return 0;
  const stored=Math.max(0,Number(row.attendance.workMinutes||0));
  if(row.attendance.sessionType==='extra')return stored;
  return Math.max(0,stored-Number(signoffBreakMinutes(row)||0));
}
function signoffReviewTable(data,employeeId){
  const rows=signoffAttendanceRows(data,employeeId);
  if(!rows.length)return '<div class="monthly-signoff-empty">확인할 근무 기록이 없습니다.</div>';
  return '<div class="monthly-signoff-records">'+rows.map(row=>{
    const a=row.attendance,s=row.schedule||{};
    const assigned=s.scheduledStart?String(s.scheduledStart).slice(0,5)+'–'+String(s.scheduledEnd).slice(0,5):'—';
    const actual=a?.clockIn?fmtTime(a.clockIn)+'–'+fmtTime(a.clockOut):'미출근';
    const kind=a?.sessionType==='extra'?'추가근무':'기본근무';
    const rest=a?.clockIn?signoffBreakMinutes(row)+'분':'—';
    return '<div class="monthly-signoff-record"><div><b>'+esc(row.date.slice(5).replace('-','/'))+' · '+esc(kind)+'</b><span>배정 '+esc(assigned)+'</span></div><div><span>'+esc(actual)+'</span><small>휴게 '+esc(rest)+' · 순 '+esc(a?.clockIn?formatMinutes(signoffNetMinutes(row)):'—')+'</small></div></div>';
  }).join('')+'</div>';
}
function signoffCanvasMarkup(id){
  return '<div class="signature-pad-wrap"><div class="signature-pad-head"><span>직접 서명</span><button type="button" data-clear-signature="'+id+'">다시 쓰기</button></div><canvas id="'+id+'" class="signature-pad" width="640" height="220" aria-label="서명 입력 영역"></canvas><small>손가락 또는 마우스로 서명해 주세요.</small></div>';
}
function bindSignaturePad(id){
  const canvas=document.getElementById(id);
  if(!canvas)return null;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#111827';
  let drawing=false,last=null,hasInk=false;
  const point=(e)=>{const rect=canvas.getBoundingClientRect();const src=e.touches?.[0]||e;return{x:(src.clientX-rect.left)*canvas.width/rect.width,y:(src.clientY-rect.top)*canvas.height/rect.height};};
  const start=(e)=>{e.preventDefault();drawing=true;last=point(e);};
  const move=(e)=>{if(!drawing)return;e.preventDefault();const p=point(e);ctx.beginPath();ctx.moveTo(last.x,last.y);ctx.lineTo(p.x,p.y);ctx.stroke();last=p;hasInk=true;};
  const end=(e)=>{if(drawing)e.preventDefault();drawing=false;last=null;};
  canvas.addEventListener('pointerdown',start);canvas.addEventListener('pointermove',move);window.addEventListener('pointerup',end);
  document.querySelector('[data-clear-signature="'+id+'"]')?.addEventListener('click',()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);hasInk=false;});
  return{hasInk:()=>hasInk,data:()=>canvas.toDataURL('image/png')};
}
function createMandatorySignoffLayer(html){
  document.querySelector('.monthly-signoff-backdrop')?.remove();
  const wrap=document.createElement('div');
  wrap.className='monthly-signoff-backdrop';
  wrap.innerHTML='<section class="monthly-signoff-sheet glass-surface" role="dialog" aria-modal="true">'+html+'</section>';
  document.body.appendChild(wrap);
  requestAnimationFrame(()=>wrap.classList.add('is-open'));
  return wrap;
}
async function openStaffMonthlySignoff(month,status){
  if(document.querySelector('.monthly-signoff-backdrop'))return;
  const employee=employeeById(session.employeeId);
  const reviewData=await api.bootstrap(session.token,month);
  const layer=createMandatorySignoffLayer(
    '<div class="monthly-signoff-heading"><span>월말 근무기록 확인</span><h2>'+esc(monthTitle(month))+' 기록을 확인해 주세요.</h2><p>다음 달로 넘어가기 전에 본인의 근무기록을 확인하고 서명해야 합니다.</p></div>'+
    '<div class="monthly-signoff-legal"><b>휴게시간 안내</b><span>기본 근무의 Excel 보고서는 휴게시간 60분을 별도 표시하고 근로시간에서 제외합니다. 추가근무는 실제 입력한 휴게시간을 적용합니다.</span></div>'+
    '<div class="monthly-signoff-summary"><div><span>근무일</span><b>'+Number(status.summary?.attendanceDays||0)+'일</b></div><div><span>근무구간</span><b>'+Number(status.summary?.sessions||0)+'건</b></div><div><span>기록 휴게</span><b>'+formatMinutes(Number(status.summary?.recordedBreakMinutes||0))+'</b></div></div>'+
    '<div class="monthly-signoff-review-title"><b>내 근무기록</b><span>날짜별 기록을 끝까지 확인해 주세요.</span></div>'+signoffReviewTable(reviewData,session.employeeId)+
    '<div class="monthly-signoff-confirm"><label><input type="checkbox" id="monthlyReviewConfirmed"><span>위 '+esc(monthTitle(month))+' 근무기록을 모두 확인했습니다.</span></label><div class="monthly-signoff-choice"><label><input type="radio" name="monthlyReviewStatus" value="no_changes"><span>수정 필요사항이 없습니다.</span></label><label><input type="radio" name="monthlyReviewStatus" value="corrected"><span>수정사항을 관리자와 확인했고 반영 완료했습니다.</span></label></div><textarea id="monthlyReviewNote" rows="3" maxlength="1000" placeholder="수정사항 반영 완료를 선택한 경우 확인 내용을 적어주세요."></textarea></div>'+
    signoffCanvasMarkup('staffMonthlySignature')+
    '<div class="monthly-signoff-notice">이 서명은 해당 월 근무기록을 확인했다는 의미이며, 임금·근로조건에 관한 법적 권리를 포기한다는 의미가 아닙니다. 서명 후 기록이 수정되면 다시 확인·서명해야 합니다.</div>'+
    '<button class="action-button primary-action" id="submitStaffMonthlySignoff"><span>확인하고 서명 완료</span></button>'
  );
  const pad=bindSignaturePad('staffMonthlySignature');
  document.querySelector('#submitStaffMonthlySignoff').onclick=async()=>{
    const confirmed=document.querySelector('#monthlyReviewConfirmed')?.checked===true;
    const reviewStatus=document.querySelector('input[name="monthlyReviewStatus"]:checked')?.value||'';
    const reviewNote=document.querySelector('#monthlyReviewNote')?.value.trim()||'';
    if(!confirmed)return toastMsg('근무기록 확인 체크가 필요합니다.');
    if(!reviewStatus)return toastMsg('수정 필요 여부를 선택해 주세요.');
    if(reviewStatus==='corrected'&&reviewNote.length<2)return toastMsg('수정 확인 내용을 입력해 주세요.');
    if(!pad?.hasInk())return toastMsg('서명을 작성해 주세요.');
    const button=document.querySelector('#submitStaffMonthlySignoff');
    setPending(button,true,'서명 저장 중');
    try{
      await api.monthlySignoffStaff(session.token,{month,reviewStatus,reviewNote,signatureDataUrl:pad.data()});
      clearSignoffStatus(month);
      layer.remove();
      toastMsg(monthTitle(month)+' 근무기록 확인이 완료되었습니다.');
      haptic?.(10);
    }catch(error){toastMsg(error.message);}
    finally{if(button?.isConnected)setPending(button,false);}
  };
}
async function checkStaffMonthlySignoff(){
  if(monthlySignoffChecking||session?.role!=='staff'||document.querySelector('.monthly-signoff-backdrop'))return;
  monthlySignoffChecking=true;
  try{
    const due=await requiredStaffSignoff();
    if(due)await openStaffMonthlySignoff(due.month,due.status);
  }catch(error){console.error('Monthly signoff check failed',error);}
  finally{monthlySignoffChecking=false;}
}

function adminSignoffStatusMarkup(status){
  const employees=status?.employees||[];
  return '<div class="admin-signoff-status-list">'+employees.map(row=>'<div class="'+(row.valid?'is-valid':'is-missing')+'"><span><b>'+esc(row.name)+'</b><small>'+esc(row.position||'직원')+'</small></span><em>'+(row.valid?'서명 완료':row.signed?'재확인 필요':'미서명')+'</em></div>').join('')+'</div>';
}
async function openAdminMonthlySignoff(targetMonth){
  const status=await getSignoffStatus(targetMonth,{force:true});
  const valid=status.employees?.filter(r=>r.valid).length||0,total=status.employees?.length||0;
  openSheet(
    '<div class="sheet-heading"><div><span class="sheet-kicker">월 마감 서명</span><h2>'+esc(monthTitle(targetMonth))+' 근태기록 마감</h2><p>근로자 서명을 모두 확인한 뒤 관리자가 최종 서명합니다.</p></div></div>'+
    '<div class="monthly-signoff-summary admin"><div><span>대상 직원</span><b>'+total+'명</b></div><div><span>유효 서명</span><b>'+valid+'명</b></div><div><span>관리자 서명</span><b>'+(status.adminValid?'완료':'대기')+'</b></div></div>'+
    adminSignoffStatusMarkup(status)+
    (status.allEmployeesValid?signoffCanvasMarkup('adminMonthlySignature'):'<div class="sheet-notice">모든 근로자의 유효한 월말 서명이 완료되어야 관리자 서명을 할 수 있습니다.</div>')+
    (status.allEmployeesValid?'<button class="action-button primary-action" id="submitAdminMonthlySignoff"><span>'+(status.adminValid?'관리자 서명 다시 작성':'관리자 최종 서명')+'</span></button>':'')+
    '<div class="monthly-signoff-notice">근태 기록이 수정되거나 근로자가 다시 서명하면 기존 관리자 서명은 자동으로 재확인 대상이 됩니다.</div>',
    {size:'compact monthly-admin-signoff-sheet'}
  );
  if(!status.allEmployeesValid)return;
  const pad=bindSignaturePad('adminMonthlySignature');
  document.querySelector('#submitAdminMonthlySignoff').onclick=async()=>{
    if(!pad?.hasInk())return toastMsg('관리자 서명을 작성해 주세요.');
    const button=document.querySelector('#submitAdminMonthlySignoff');
    setPending(button,true,'서명 저장 중');
    try{
      await api.monthlySignoffAdmin(session.token,{month:targetMonth,signatureDataUrl:pad.data()});
      clearSignoffStatus(targetMonth);
      dismissLayer(document.querySelector('.sheet-backdrop'));
      toastMsg('관리자 월 마감 서명이 완료되었습니다.');
    }catch(error){toastMsg(error.message);}
    finally{if(button?.isConnected)setPending(button,false);}
  };
}
function enhanceAdminMonthlySignoff(){
  if(session?.role!=='admin'||typeof adminSection==='undefined'||adminSection!=='work'||typeof adminWorkView==='undefined'||adminWorkView!=='attendance')return;
  const actions=document.querySelector('.admin-work-actions');
  if(!actions||document.querySelector('#adminMonthlySignoff'))return;
  const button=document.createElement('button');
  button.className='admin-secondary-cta';
  button.id='adminMonthlySignoff';
  button.innerHTML=icon('edit')+'<span>월 마감</span>';
  const excel=document.querySelector('#exportExcel');
  actions.insertBefore(button,excel||null);
  button.onclick=()=>openAdminMonthlySignoff(adminWorkMonth);
}
function unsignedExcelWarningText(status){
  const employees=status?.employees||[];
  const unsigned=employees.filter(row=>!row.valid);
  const missing=unsigned.filter(row=>!row.signed).length;
  const stale=unsigned.filter(row=>row.signed).length;
  const parts=[];
  if(missing)parts.push('미서명 '+missing+'명');
  if(stale)parts.push('재확인 필요 '+stale+'명');
  if(!status?.adminValid)parts.push('관리자 서명 미완료');
  return parts.join(' · ')||'서명 미완료';
}
function openUnsignedExcelWarning(target,status){
  return new Promise((resolve)=>{
    const detail=unsignedExcelWarningText(status);
    openSheet('<div class="sheet-heading"><div><span class="sheet-kicker">Excel 다운로드</span><h2>서명이 아직 완료되지 않았습니다.</h2><p>'+esc(detail)+'</p></div></div><div class="sheet-notice">서명 없이도 Excel을 내려받을 수 있습니다. 미완료 서명란은 빈칸으로 출력되므로 인쇄 후 수기로 서명할 수 있습니다.</div><div class="sheet-actions"><button class="action-button secondary-action" id="cancelUnsignedExcel"><span>취소</span></button><button class="action-button primary-action" id="continueUnsignedExcel"><span>서명 없이 다운로드</span></button></div>',{size:'compact'});
    document.querySelector('#cancelUnsignedExcel').onclick=()=>{dismissLayer(document.querySelector('.sheet-backdrop'));resolve(false);};
    document.querySelector('#continueUnsignedExcel').onclick=()=>{dismissLayer(document.querySelector('.sheet-backdrop'));resolve(true);};
  });
}
const baseExportExcelForSignoff=exportExcel;
exportExcel=async function(){
  const target=typeof adminWorkMonth!=='undefined'?adminWorkMonth:month;
  try{
    const status=await getSignoffStatus(target,{force:true});
    if(!status.allEmployeesValid||!status.adminValid){
      const proceed=await openUnsignedExcelWarning(target,status);
      if(!proceed)return;
    }
  }catch(error){
    const proceed=window.confirm('서명 상태를 확인하지 못했습니다. 그래도 Excel을 다운로드할까요?');
    if(!proceed)return;
  }
  return baseExportExcelForSignoff();
};

const baseRenderStaffForSignoff=renderStaff;
renderStaff=function(){baseRenderStaffForSignoff();setTimeout(checkStaffMonthlySignoff,0);};
const baseRenderTodayForSignoff=renderToday;
renderToday=function(){baseRenderTodayForSignoff();setTimeout(checkStaffMonthlySignoff,0);};
const baseRenderRecordsForSignoff=renderRecords;
renderRecords=function(){baseRenderRecordsForSignoff();setTimeout(checkStaffMonthlySignoff,0);};
const baseRenderAdminForSignoff=renderAdmin;
renderAdmin=function(){baseRenderAdminForSignoff();setTimeout(enhanceAdminMonthlySignoff,0);};

function installSignoffBackGuard(){
  if(window.__monthlySignoffBackGuard||typeof closeInternalViewForBack!=='function')return;
  const base=closeInternalViewForBack;
  closeInternalViewForBack=function(){
    if(document.querySelector('.monthly-signoff-backdrop'))return true;
    return base();
  };
  window.__monthlySignoffBackGuard=true;
}
window.addEventListener('load',installSignoffBackGuard,{once:true});
window.__attendanceMonthlySignoffLoaded=true;
