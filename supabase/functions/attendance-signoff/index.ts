import { createClient } from '@supabase/supabase-js';

const H={
  'Access-Control-Allow-Origin':'*',
  'Access-Control-Allow-Headers':'authorization, apikey, content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Content-Type':'application/json; charset=utf-8',
};
const db=createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  {auth:{persistSession:false,autoRefreshToken:false}}
);
const out=(body:any,status=200)=>new Response(JSON.stringify(body),{status,headers:H});
const monthOk=(v:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(v);
const text=(v:any,max=2000)=>String(v??'').trim().slice(0,max);
const hex=(a:ArrayBuffer)=>[...new Uint8Array(a)].map(x=>x.toString(16).padStart(2,'0')).join('');
const sha=async(v:string)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v)));
const currentMonth=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
function monthBounds(month:string){const[y,m]=month.split('-').map(Number);const lo=month+'-01';const d=new Date(Date.UTC(y,m,1));return{lo,hi:d.toISOString().slice(0,10)};}
function stableRows(rows:any[],keys:string[]){return rows.map((row:any)=>Object.fromEntries(keys.map((key)=>[key,row?.[key]??null]))).sort((a:any,b:any)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));}
function validSignature(value:any){const v=String(value||'');return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length>=200&&v.length<=350000;}
async function session(req:Request){
  const h=req.headers.get('authorization')||'';
  if(!h.startsWith('Bearer '))return null;
  const token_hash=await sha(h.slice(7).trim());
  const{data,error}=await db.from('app_sessions').select('role,employee_id,expires_at').eq('token_hash',token_hash).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(error||!data)return null;
  if(data.role==='staff'){
    const{data:e}=await db.from('employees').select('id,active').eq('id',data.employee_id).maybeSingle();
    if(!e?.active)return null;
  }
  return data;
}
async function monthData(month:string,employeeId:string|null=null){
  const{lo,hi}=monthBounds(month);
  let sq=db.from('schedules').select('employee_id,work_date,scheduled_start,scheduled_end,shift_type').gte('work_date',lo).lt('work_date',hi);
  let xq=db.from('extra_schedules').select('employee_id,work_date,scheduled_start,scheduled_end,shift_type').gte('work_date',lo).lt('work_date',hi);
  let aq=db.from('attendance').select('id,employee_id,work_date,session_no,session_type,clock_in,clock_out,break_minutes,work_minutes,late_minutes,early_leave_minutes,overtime_minutes,extra_reason_category,extra_reason_detail,extra_review_status,updated_at').gte('work_date',lo).lt('work_date',hi);
  if(employeeId){sq=sq.eq('employee_id',employeeId);xq=xq.eq('employee_id',employeeId);aq=aq.eq('employee_id',employeeId);}
  const[s,x,a]=await Promise.all([sq,xq,aq]);
  if(s.error||x.error||a.error)throw s.error||x.error||a.error;
  return{schedules:s.data||[],extraSchedules:x.data||[],attendance:a.data||[]};
}
async function employeeSnapshot(employeeId:string,month:string){
  const d=await monthData(month,employeeId);
  const payload={
    schedules:stableRows(d.schedules,['employee_id','work_date','scheduled_start','scheduled_end','shift_type']),
    extraSchedules:stableRows(d.extraSchedules,['employee_id','work_date','scheduled_start','scheduled_end','shift_type']),
    attendance:stableRows(d.attendance,['id','employee_id','work_date','session_no','session_type','clock_in','clock_out','break_minutes','work_minutes','late_minutes','early_leave_minutes','overtime_minutes','extra_reason_category','extra_reason_detail','extra_review_status','updated_at']),
  };
  return{hash:await sha(JSON.stringify(payload)),data:d};
}
function summary(d:any){
  const attendance=d.attendance||[];
  const schedules=d.schedules||[];
  const scheduledDays=new Set([...schedules,...(d.extraSchedules||[])].map((r:any)=>r.work_date)).size;
  const attendanceDays=new Set(attendance.filter((r:any)=>r.clock_in).map((r:any)=>r.work_date)).size;
  const sessions=attendance.filter((r:any)=>r.clock_in).length;
  const scheduleMap=new Map(schedules.map((r:any)=>[r.work_date,r]));
  const minutes=(value:any)=>{const[h,m]=String(value||'').slice(0,5).split(':').map(Number);return Number.isFinite(h)&&Number.isFinite(m)?h*60+m:0;};
  const breakMinutes=attendance.reduce((n:number,r:any)=>{
    if(!r.clock_in)return n;
    if(r.session_type==='extra')return n+Math.max(0,Number(r.break_minutes||0));
    const schedule:any=scheduleMap.get(r.work_date);
    if(schedule?.scheduled_start&&schedule?.scheduled_end){
      const span=Math.max(0,minutes(schedule.scheduled_end)-minutes(schedule.scheduled_start));
      return n+Math.min(60,span);
    }
    return n+Math.max(0,Number(r.break_minutes||0));
  },0);
  return{scheduledDays,attendanceDays,sessions,recordedBreakMinutes:breakMinutes};
}
async function relevantEmployeeIds(month:string){
  const d=await monthData(month,null);
  return [...new Set([...d.schedules,...d.extraSchedules,...d.attendance].map((r:any)=>r.employee_id).filter(Boolean))].sort();
}
async function staffValidity(employeeId:string,month:string){
  const snap=await employeeSnapshot(employeeId,month);
  const{data}=await db.from('monthly_employee_signoffs').select('*').eq('month_key',month).eq('employee_id',employeeId).maybeSingle();
  return{record:data||null,valid:Boolean(data&&data.snapshot_hash===snap.hash),snapshot:snap};
}
async function adminSnapshot(month:string){
  const d=await monthData(month,null);
  const ids=await relevantEmployeeIds(month);
  const signoffs:any[]=[];
  for(const id of ids){
    const status=await staffValidity(id,month);
    signoffs.push({employee_id:id,valid:status.valid,snapshot_hash:status.record?.snapshot_hash||'',signed_at:status.record?.signed_at||''});
  }
  const payload={
    schedules:stableRows(d.schedules,['employee_id','work_date','scheduled_start','scheduled_end','shift_type']),
    extraSchedules:stableRows(d.extraSchedules,['employee_id','work_date','scheduled_start','scheduled_end','shift_type']),
    attendance:stableRows(d.attendance,['id','employee_id','work_date','session_no','session_type','clock_in','clock_out','break_minutes','work_minutes','late_minutes','early_leave_minutes','overtime_minutes','extra_review_status','updated_at']),
    employeeSignoffs:signoffs,
  };
  return{hash:await sha(JSON.stringify(payload)),ids,signoffs};
}
async function statusFor(s:any,month:string){
  if(s.role==='staff'){
    const v=await staffValidity(s.employee_id,month);
    return out({role:'staff',month,required:(v.snapshot.data.schedules.length+v.snapshot.data.extraSchedules.length+v.snapshot.data.attendance.length)>0,signed:Boolean(v.record),valid:v.valid,reviewStatus:v.record?.review_status||'',reviewNote:v.record?.review_note||'',signedAt:v.record?.signed_at||null,summary:summary(v.snapshot.data)});
  }
  const ids=await relevantEmployeeIds(month);
  const{data:employees}=await db.from('employees').select('id,name,position').in('id',ids.length?ids:['00000000-0000-0000-0000-000000000000']).order('name');
  const rows:any[]=[];
  for(const id of ids){
    const v=await staffValidity(id,month);
    const e=(employees||[]).find((x:any)=>x.id===id);
    rows.push({employeeId:id,name:e?.name||'직원',position:e?.position||'',signed:Boolean(v.record),valid:v.valid,reviewStatus:v.record?.review_status||'',signedAt:v.record?.signed_at||null});
  }
  const adminSnap=await adminSnapshot(month);
  const{data:admin}=await db.from('monthly_admin_signoffs').select('*').eq('month_key',month).maybeSingle();
  return out({role:'admin',month,employees:rows,allEmployeesValid:rows.every(r=>r.valid),adminSigned:Boolean(admin),adminValid:Boolean(admin&&admin.snapshot_hash===adminSnap.hash),adminSignedAt:admin?.signed_at||null});
}
async function signStaff(s:any,b:any){
  const month=text(b.month,7),reviewStatus=text(b.reviewStatus,40),reviewNote=text(b.reviewNote,1000),signature=text(b.signatureDataUrl,350000);
  if(!monthOk(month)||month>currentMonth())return out({error:'서명할 월을 확인해 주세요.'},400);
  if(!['no_changes','corrected'].includes(reviewStatus))return out({error:'근무기록 확인 결과를 선택해 주세요.'},400);
  if(reviewStatus==='corrected'&&reviewNote.length<2)return out({error:'수정 확인 내용을 2자 이상 입력해 주세요.'},400);
  if(!validSignature(signature))return out({error:'서명을 다시 작성해 주세요.'},400);
  const snap=await employeeSnapshot(s.employee_id,month);
  if(!snap.data.schedules.length&&!snap.data.extraSchedules.length&&!snap.data.attendance.length)return out({error:'해당 월에 확인할 근무기록이 없습니다.'},400);
  const now=new Date().toISOString();
  const{error}=await db.from('monthly_employee_signoffs').upsert({month_key:month,employee_id:s.employee_id,signature_data_url:signature,review_status:reviewStatus,review_note:reviewNote||null,snapshot_hash:snap.hash,signed_at:now,updated_at:now},{onConflict:'month_key,employee_id'});
  if(error)throw error;
  await db.from('monthly_admin_signoffs').delete().eq('month_key',month);
  return out({ok:true,signedAt:now});
}
async function signAdmin(s:any,b:any){
  const month=text(b.month,7),signature=text(b.signatureDataUrl,350000);
  if(!monthOk(month)||month>currentMonth())return out({error:'서명할 월을 확인해 주세요.'},400);
  if(!validSignature(signature))return out({error:'관리자 서명을 다시 작성해 주세요.'},400);
  const snap=await adminSnapshot(month);
  if(!snap.ids.length)return out({error:'해당 월에 근무기록이 없습니다.'},400);
  if(snap.signoffs.some((r:any)=>!r.valid))return out({error:'모든 근로자의 월말 확인 서명이 완료된 뒤 관리자 서명을 진행해 주세요.'},409);
  const now=new Date().toISOString();
  const{error}=await db.from('monthly_admin_signoffs').upsert({month_key:month,signature_data_url:signature,snapshot_hash:snap.hash,signed_at:now,updated_at:now},{onConflict:'month_key'});
  if(error)throw error;
  return out({ok:true,signedAt:now});
}

Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:H});
  if(req.method!=='POST')return out({error:'지원하지 않는 요청입니다.'},405);
  try{
    const s=await session(req);
    if(!s)return out({error:'로그인이 만료되었습니다. 다시 로그인해 주세요.'},401);
    const b=await req.json().catch(()=>({}));
    const action=text(b.action,40),month=text(b.month,7);
    if(action==='status'){
      if(!monthOk(month))return out({error:'조회할 월을 확인해 주세요.'},400);
      return statusFor(s,month);
    }
    if(action==='sign_staff'){
      if(s.role!=='staff')return out({error:'직원 계정에서 서명해 주세요.'},403);
      return signStaff(s,b);
    }
    if(action==='sign_admin'){
      if(s.role!=='admin')return out({error:'관리자만 서명할 수 있습니다.'},403);
      return signAdmin(s,b);
    }
    return out({error:'지원하지 않는 월말 확인 동작입니다.'},400);
  }catch(error:any){
    console.error(error);
    return out({error:error?.message||'월말 확인 처리 중 오류가 발생했습니다.'},500);
  }
});