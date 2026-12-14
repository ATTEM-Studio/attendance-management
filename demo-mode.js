/* Local-only sandbox. A demo token is never sent to production APIs. */
const DEMO_KEY='attendance-demo-sandbox-v2';
const DEMO_REPORT='https://ndczsguqlwyiuqvsmvcb.supabase.co/functions/v1/attendance-demo-report';
function demoToken(v){return String(v||'').startsWith('demo:');}
function demoOn(){return demoToken(session&&session.token);}
function demoNow(){return new Date().toISOString();}
function demoId(p){return 'demo-'+p+'-'+Date.now()+'-'+Math.random().toString(36).slice(2,6);}
function demoIso(d,t){return new Date(d+'T'+t+':00+09:00').toISOString();}
function demoOffset(n){const d=new Date(kstDate()+'T00:00:00+09:00');d.setUTCDate(d.getUTCDate()+n);return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
function demoSeed(){
  const today=kstDate(),a='demo-e1',b='demo-e2',d1=demoOffset(-6),d2=demoOffset(-4);
  return {version:2,storeName:'근태관리 체험 매장',
    employees:[{id:a,name:'김민수',position:'바리스타',active:true},{id:b,name:'이서연',position:'베이커',active:true}],
    schedules:[
      {id:'demo-s1',employeeId:a,workDate:today,scheduledStart:'09:00',scheduledEnd:'18:00',shiftType:'open_middle'},
      {id:'demo-s2',employeeId:a,workDate:d1,scheduledStart:'09:00',scheduledEnd:'18:00',shiftType:'open_middle'},
      {id:'demo-s3',employeeId:b,workDate:d2,scheduledStart:'10:00',scheduledEnd:'19:00',shiftType:'middle_close'}
    ],
    attendance:[
      {id:'demo-a1',employeeId:a,workDate:d1,sessionNo:1,sessionType:'base',clockIn:demoIso(d1,'08:58'),clockOut:demoIso(d1,'18:05'),breakMinutes:0,workMinutes:547,lateMinutes:0,earlyLeaveMinutes:0,overtimeMinutes:5,clockOutCancelCount:0,extraReasonCategory:'',extraReasonDetail:'',extraBreakConfirmed:false,extraReviewStatus:'',extraReviewNote:'',createdAt:demoIso(d1,'08:58'),updatedAt:demoIso(d1,'18:05')},
      {id:'demo-a2',employeeId:b,workDate:d2,sessionNo:1,sessionType:'base',clockIn:demoIso(d2,'10:03'),clockOut:demoIso(d2,'19:00'),breakMinutes:0,workMinutes:537,lateMinutes:3,earlyLeaveMinutes:0,overtimeMinutes:0,clockOutCancelCount:0,extraReasonCategory:'',extraReasonDetail:'',extraBreakConfirmed:false,extraReviewStatus:'',extraReviewNote:'',createdAt:demoIso(d2,'10:03'),updatedAt:demoIso(d2,'19:00')}
    ],
    taskAssignments:[],checklistTemplates:[],auditLogs:[],
    community:{posts:[],comments:[]},staffSigns:{},adminSigns:{}};
}
function demoRead(){try{const x=JSON.parse(localStorage.getItem(DEMO_KEY)||'null');if(x&&x.version===2)return x;}catch(e){}const x=demoSeed();demoWrite(x);return x;}
function demoWrite(x){localStorage.setItem(DEMO_KEY,JSON.stringify(x));return x;}
function demoMonth(v){return String(v||'').slice(0,7);}
function demoRows(x,m,id){const f=r=>demoMonth(r.workDate)===m&&(!id||r.employeeId===id);return{schedules:x.schedules.filter(f),attendance:x.attendance.filter(f),tasks:x.taskAssignments.filter(f)};}
function demoSnap(x,id,m){const r=demoRows(x,m,id);return JSON.stringify({s:r.schedules,a:r.attendance});}
function demoIds(x,m){return [...new Set(x.schedules.concat(x.attendance).filter(r=>demoMonth(r.workDate)===m).map(r=>r.employeeId))];}
function demoStaffValid(x,id,m){const r=x.staffSigns[m+'|'+id]||null,s=demoSnap(x,id,m);return{record:r,valid:!!(r&&r.snapshot===s),snapshot:s};}
function demoAdminSnap(x,m){return JSON.stringify(demoIds(x,m).sort().map(id=>{const s=demoStaffValid(x,id,m);return{id:id,valid:s.valid,snapshot:s.record&&s.record.snapshot||''};}));}
function demoBootstrap(m){
  const x=demoRead(),r=demoRows(x,m),staff=session.role==='staff',id=session.employeeId;
  return{version:99,storeName:x.storeName,employees:staff?x.employees.filter(e=>e.id===id):x.employees,schedules:staff?r.schedules.filter(e=>e.employeeId===id):r.schedules,attendance:staff?r.attendance.filter(e=>e.employeeId===id):r.attendance,taskAssignments:staff?r.tasks.filter(e=>e.employeeId===id):r.tasks,checklistTemplates:[],auditLogs:[],admin:{name:'체험 관리자'}};
}
function demoSchedule(x,id,d){return x.schedules.find(s=>s.employeeId===id&&s.workDate===d);}
function demoSessions(x,id,d){return x.attendance.filter(a=>a.employeeId===id&&a.workDate===d).sort((p,q)=>Number(p.sessionNo)-Number(q.sessionNo));}
async function demoAttendance(id,action,o){
  const x=demoRead(),d=kstDate(),m=demoMonth(d),list=demoSessions(x,id,d),open=list.find(a=>a.clockIn&&!a.clockOut),sch=demoSchedule(x,id,d);o=o||{};
  if((action==='clock_in'||action==='start_extra')&&open)throw new Error('이미 진행 중인 근무가 있습니다.');
  if(action==='clock_in'){
    if(!sch)throw new Error('오늘 배정된 근무표가 없어 추가 근무로 시작해야 합니다.');
    if(list.length)throw new Error('오늘 기본 출근 기록이 이미 있습니다.');
    x.attendance.push({id:demoId('att'),employeeId:id,workDate:d,sessionNo:1,sessionType:'base',clockIn:demoNow(),clockOut:null,breakMinutes:0,workMinutes:0,lateMinutes:0,earlyLeaveMinutes:0,overtimeMinutes:0,clockOutCancelCount:0,extraReasonCategory:'',extraReasonDetail:'',extraBreakConfirmed:false,extraReviewStatus:'',extraReviewNote:'',createdAt:demoNow(),updatedAt:demoNow()});
  }else if(action==='start_extra'){
    if(!o.extraReasonCategory||String(o.extraReasonDetail||'').trim().length<2)throw new Error('추가 근무 사유와 상세 내용을 입력해 주세요.');
    x.attendance.push({id:demoId('att'),employeeId:id,workDate:d,sessionNo:list.length+1,sessionType:'extra',clockIn:demoNow(),clockOut:null,breakMinutes:0,workMinutes:0,lateMinutes:0,earlyLeaveMinutes:0,overtimeMinutes:0,clockOutCancelCount:0,extraReasonCategory:o.extraReasonCategory,extraReasonDetail:String(o.extraReasonDetail).trim(),extraBreakConfirmed:false,extraReviewStatus:'pending',extraReviewNote:'',createdAt:demoNow(),updatedAt:demoNow()});
  }else if(action==='clock_out'){
    if(!open)throw new Error('먼저 출근 처리가 필요합니다.');
    const gross=Math.max(0,Math.floor((Date.now()-new Date(open.clockIn).getTime())/60000));
    if(open.sessionType==='extra'){if(o.breakMinutes===undefined||o.breakMinutes==='')throw new Error('추가 근무 휴게시간을 입력해 주세요.');open.breakMinutes=Number(o.breakMinutes);open.workMinutes=Math.max(0,gross-open.breakMinutes);open.extraBreakConfirmed=true;}else open.workMinutes=gross;
    open.clockOut=demoNow();open.updatedAt=demoNow();
  }else if(action==='cancel_clock_out'){
    const last=list.filter(a=>a.clockOut).pop();if(!last)throw new Error('취소할 퇴근 기록이 없습니다.');last.clockOut=null;last.workMinutes=0;last.breakMinutes=0;last.updatedAt=demoNow();
  }
  delete x.adminSigns[m];demoWrite(x);if(typeof clearSignoffStatus==='function')clearSignoffStatus(m);return{ok:true};
}
function demoSignoff(body){
  const x=demoRead(),m=String(body.month||currentMonth()),act=body.action;
  if(act==='status'){
    if(session.role==='staff'){const s=demoStaffValid(x,session.employeeId,m),r=demoRows(x,m,session.employeeId),sm=r.attendance.filter(a=>a.clockIn);return{role:'staff',month:m,required:r.schedules.length+r.attendance.length>0,signed:!!s.record,valid:s.valid,reviewStatus:s.record&&s.record.reviewStatus||'',reviewNote:s.record&&s.record.reviewNote||'',signedAt:s.record&&s.record.signedAt||null,summary:{scheduledDays:new Set(r.schedules.map(z=>z.workDate)).size,attendanceDays:new Set(sm.map(z=>z.workDate)).size,sessions:sm.length,recordedBreakMinutes:sm.reduce((n,a)=>n+(a.sessionType==='extra'?Number(a.breakMinutes||0):60),0)}};}
    const es=demoIds(x,m).map(id=>{const e=x.employees.find(v=>v.id===id),s=demoStaffValid(x,id,m);return{employeeId:id,name:e.name,position:e.position,signed:!!s.record,valid:s.valid,reviewStatus:s.record&&s.record.reviewStatus||'',signedAt:s.record&&s.record.signedAt||null};});
    const a=x.adminSigns[m],snap=demoAdminSnap(x,m);return{role:'admin',month:m,employees:es,allEmployeesValid:es.every(e=>e.valid),adminSigned:!!a,adminValid:!!(a&&a.snapshot===snap),adminSignedAt:a&&a.signedAt||null};
  }
  if(act==='sign_staff'){x.staffSigns[m+'|'+session.employeeId]={signatureDataUrl:body.signatureDataUrl,reviewStatus:body.reviewStatus,reviewNote:body.reviewNote||'',snapshot:demoSnap(x,session.employeeId,m),signedAt:demoNow()};delete x.adminSigns[m];demoWrite(x);return{ok:true};}
  if(act==='sign_admin'){if(demoIds(x,m).some(id=>!demoStaffValid(x,id,m).valid))throw new Error('모든 근로자의 월말 확인 서명이 완료되어야 합니다.');x.adminSigns[m]={signatureDataUrl:body.signatureDataUrl,snapshot:demoAdminSnap(x,m),signedAt:demoNow()};demoWrite(x);return{ok:true};}
  throw new Error('지원하지 않는 체험 서명 동작입니다.');
}
function demoCommunity(body){
  const x=demoRead(),p=x.community.posts,c=x.community.comments;
  if(body.action==='list'){const v=session.role==='admin'?p:p.filter(z=>z.visibility==='community'||z.authorEmployeeId===session.employeeId);return{posts:v,comments:c.filter(z=>v.some(q=>q.id===z.postId)),role:session.role,employeeId:session.employeeId||null};}
  if(body.action==='create_post'){const e=x.employees.find(z=>z.id===session.employeeId),z={id:demoId('post'),authorEmployeeId:session.role==='staff'?session.employeeId:null,authorName:session.role==='admin'?'관리자':e.name,category:body.category,visibility:body.visibility,title:body.title,body:body.body,workDate:body.workDate||null,attendanceSnapshot:{},status:'open',resolvedAt:null,createdAt:demoNow(),updatedAt:demoNow()};p.unshift(z);demoWrite(x);return{post:z};}
  if(body.action==='create_comment'){const e=x.employees.find(z=>z.id===session.employeeId),z={id:demoId('comment'),postId:body.postId,authorType:session.role,authorEmployeeId:session.role==='staff'?session.employeeId:null,authorName:session.role==='admin'?'관리자':e.name,body:body.body,createdAt:demoNow()};c.push(z);demoWrite(x);return{comment:z};}
  if(body.action==='update_status'){const z=p.find(q=>q.id===body.postId);z.status=body.status;demoWrite(x);return{post:z};}
  if(body.action==='delete_post'){x.community.posts=p.filter(z=>z.id!==body.postId);x.community.comments=c.filter(z=>z.postId!==body.postId);demoWrite(x);return{ok:true};}
  throw new Error('지원하지 않는 체험 커뮤니티 동작입니다.');
}
function demoPayload(m){const x=demoRead(),r=demoRows(x,m),s={};demoIds(x,m).forEach(id=>{const v=demoStaffValid(x,id,m);if(v.valid)s[id]=v.record;});return{storeName:x.storeName,month:m,employees:x.employees,schedules:r.schedules,attendance:r.attendance,employeeSignoffs:s,adminSignoff:x.adminSigns[m]||null};}
async function demoReq(path,opt){const body=opt.body||{},route=String(path).split('?')[0];if(route==='bootstrap')return demoBootstrap(new URLSearchParams(String(path).split('?')[1]||'').get('month')||currentMonth());if(route==='logout')return{ok:true};if(route==='attendance')return demoAttendance(session.employeeId,body.action,body);if(route==='admin-attendance')return demoAttendance(body.employeeId,body.action,body);if(route==='extra-review'){const x=demoRead(),a=x.attendance.find(z=>z.id===body.attendanceId);a.extraReviewStatus=body.status;a.extraReviewNote=body.note||'';a.extraReviewedAt=demoNow();demoWrite(x);return{ok:true};}if(route==='task-complete')return{ok:true};throw new Error('체험 모드에서는 이 관리 기능의 실제 저장을 차단했습니다.');}
async function demoExt(base,opt){const u=String(base),body=opt.body||{};if(u.includes('/attendance-signoff'))return demoSignoff(body);if(u.includes('/attendance-community'))return demoCommunity(body);if(u.includes('/attendance-report')){const m=new URL(u).searchParams.get('month')||currentMonth(),s=demoSignoff({action:'status',month:m});if(!s.allEmployeesValid||!s.adminValid)throw new Error('체험 월말 서명을 모두 완료한 뒤 Excel을 확인해 주세요.');return realExternalRequest(DEMO_REPORT,{method:'POST',body:demoPayload(m),timeout:60000,binary:true});}throw new Error('체험 모드에서는 운영 서버 호출을 차단했습니다.');}
const realRequest=request,realExternalRequest=externalRequest;
request=async function(path,opt){opt=opt||{};return demoToken(opt.token)?demoReq(path,opt):realRequest(path,opt);};
externalRequest=async function(base,opt){opt=opt||{};return demoToken(opt.token)?demoExt(base,opt):realExternalRequest(base,opt);};
async function enterDemo(role,id){const x=demoRead(),eid=id||x.employees[0].id;saveSession(role==='admin'?{role:'admin',token:'demo:admin'}:{role:'staff',employeeId:eid,token:'demo:staff:'+eid});currentTab='today';if(typeof adminSection!=='undefined')adminSection='today';loading('체험 화면을');await load(currentMonth());role==='admin'?renderAdmin():renderStaff();}
function openDemoEntry(){const x=demoRead();openSheet('<div class="sheet-heading"><div><span class="sheet-kicker">체험 모드</span><h2>운영 데이터 없이 둘러보기</h2><p>출퇴근·커뮤니티·서명은 이 브라우저에만 저장됩니다.</p></div></div><div class="demo-role-list"><button class="demo-role-card" data-dr="staff" data-de="'+esc(x.employees[0].id)+'"><b>'+esc(x.employees[0].name)+'</b><span>직원 · 오늘 스케줄 있음</span></button><button class="demo-role-card" data-dr="staff" data-de="'+esc(x.employees[1].id)+'"><b>'+esc(x.employees[1].name)+'</b><span>직원 · 스케줄 없음 / 대타 테스트</span></button><button class="demo-role-card" data-dr="admin"><b>관리자</b><span>추가근무 검토 · 월 마감 · Excel</span></button></div><div class="demo-entry-note">운영 데이터는 변경되지 않습니다.</div>',{size:'compact'});document.querySelectorAll('[data-dr]').forEach(b=>b.onclick=async()=>{dismissLayer(document.querySelector('.sheet-backdrop'));await enterDemo(b.dataset.dr,b.dataset.de||'');});}
function appendDemoEntry(){if(document.querySelector('#demoEntry')||!document.querySelector('.auth-screen'))return;const b=document.createElement('button');b.id='demoEntry';b.className='demo-login-entry';b.textContent='체험 모드';document.querySelector('.auth-screen').appendChild(b);b.onclick=openDemoEntry;}
function openDemoTools(){const x=demoRead(),staff=session.role==='staff',e=x.employees.find(z=>z.id===session.employeeId);openSheet('<div class="sheet-heading"><div><span class="sheet-kicker">체험 도구</span><h2>'+(staff?esc(e.name):'관리자')+' 역할</h2><p>운영 데이터와 분리된 로컬 체험 환경입니다.</p></div></div><div class="demo-control-grid"><button data-ds="admin"><b>관리자</b><span>관리자 화면</span></button>'+x.employees.map(z=>'<button data-ds="staff" data-de="'+esc(z.id)+'"><b>'+esc(z.name)+'</b><span>'+esc(z.position)+' 화면</span></button>').join('')+'<button id="demoMonth"><b>월말 서명 체험</b><span>'+(staff?'근로자 서명':'직원 현황·관리자 서명')+'</span></button><button id="demoReset"><b>체험 초기화</b><span>체험 데이터만 초기화</span></button><button id="demoExit" class="is-danger"><b>체험 종료</b><span>로그인으로 돌아가기</span></button></div>',{size:'compact'});document.querySelectorAll('[data-ds]').forEach(b=>b.onclick=async()=>{dismissLayer(document.querySelector('.sheet-backdrop'));await enterDemo(b.dataset.ds,b.dataset.de||'');});document.querySelector('#demoMonth').onclick=async()=>{dismissLayer(document.querySelector('.sheet-backdrop'));const m=currentMonth();if(session.role==='staff'){const s=await api.monthlySignoffStatus(session.token,m);await openStaffMonthlySignoff(m,s);}else await openAdminMonthlySignoff(m);};document.querySelector('#demoReset').onclick=async()=>{localStorage.removeItem(DEMO_KEY);dismissLayer(document.querySelector('.sheet-backdrop'));await enterDemo(session.role,session.employeeId||'');toastMsg('체험 데이터만 초기화했습니다.');};document.querySelector('#demoExit').onclick=()=>{document.querySelector('.sheet-backdrop')?.remove();saveSession(null);state=null;currentTab='today';loginView();};}
function demoChip(){document.querySelector('.demo-mode-chip')?.remove();if(!demoOn())return;const b=document.createElement('button');b.className='demo-mode-chip';b.innerHTML='<span></span>체험';document.body.appendChild(b);b.onclick=openDemoTools;}
const baseLoginViewForDemo=loginView;loginView=function(){baseLoginViewForDemo();appendDemoEntry();};
['renderStaff','renderToday','renderRecords','renderAdmin','renderStaffCommunity','renderAdminCommunity'].forEach(n=>{if(typeof globalThis[n]!=='function')return;const f=globalThis[n];globalThis[n]=function(){const v=f.apply(this,arguments);setTimeout(demoChip,0);return v;};});
window.__attendanceDemoModeLoaded=true;