import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [ui,edge,report,migration,build]=await Promise.all([
  readFile(new URL('../monthly-signoff.js',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/attendance-signoff/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/attendance-report/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../supabase/migrations/20261214183000_monthly_attendance_signoffs.sql',import.meta.url),'utf8'),
  readFile(new URL('../build.mjs',import.meta.url),'utf8'),
]);

test('monthly signoff is mandatory before rollover and records handwritten PNG signatures',()=>{
  assert.match(ui,/SIGNOFF_START_MONTH='2026-12'/);
  assert.match(ui,/signoffDaysRemaining\(\)<=2/);
  assert.match(ui,/previous>=SIGNOFF_START_MONTH/);
  assert.match(ui,/monthly-signoff-backdrop/);
  assert.match(ui,/canvas id="'\+id\+'"/);
  assert.match(ui,/toDataURL\('image\/png'\)/);
  assert.match(ui,/수정 필요사항이 없습니다/);
  assert.match(ui,/수정사항을 관리자와 확인했고 반영 완료했습니다/);
  assert.match(ui,/법적 권리를 포기한다는 의미가 아닙니다/);
});

test('record changes invalidate staff signoff and staff re-sign invalidates admin signoff',()=>{
  assert.match(edge,/snapshot_hash/);
  assert.match(edge,/data&&data\.snapshot_hash===snap\.hash/);
  assert.match(edge,/monthly_admin_signoffs'\)\.delete\(\)\.eq\('month_key',month\)/);
  assert.match(edge,/employeeSignoffs:signoffs/);
});

test('month-end review does not subtract extra-work break twice',()=>{
  assert.match(ui,/if\(row\.attendance\.sessionType==='extra'\)return stored/);
  assert.match(edge,/if\(r\.session_type==='extra'\)return n\+Math\.max\(0,Number\(r\.break_minutes\|\|0\)\)/);
});

test('admin can sign only after all relevant employees have valid signoffs',()=>{
  assert.match(edge,/snap\.signoffs\.some\(\(r:any\)=>!r\.valid\)/);
  assert.match(edge,/모든 근로자의 월말 확인 서명이 완료된 뒤 관리자 서명을 진행해 주세요/);
  assert.match(ui,/allEmployeesValid/);
  assert.match(ui,/관리자 최종 서명/);
});

test('unsigned Excel export warns once and keeps unsigned signature areas as plain blank cells',()=>{
  assert.match(ui,/openUnsignedExcelWarning/);
  assert.match(ui,/서명 없이 다운로드/);
  assert.match(ui,/수기로 서명할 수 있습니다/);
  assert.match(report,/collectMonthlySignatures/);
  assert.doesNotMatch(report,/BLANK_SIGNATURE_DATA_URL/);
  assert.match(report,/const employeeSign=signaturePack\.employee\.get\(e\.id\)\|\|null/);
  assert.match(report,/const adminSign=signaturePack\.admin\|\|null/);
  assert.doesNotMatch(report,/validateMonthlySignatures/);
});

test('employee report sheets include a 60-minute base break column and subtract breaks from work time',()=>{
  assert.match(report,/const BASE_BREAK_MINUTES=60/);
  assert.match(report,/scheduledSpanMinutes\(schedule\)-baseBreakMinutes\(schedule\)/);
  assert.match(report,/gross-reportBreakMinutes\(attendance,schedule\)/);
  assert.match(report,/휴게시간 제외 기준/);
  assert.match(report,/기본근무 휴게 60분/);
  assert.match(report,/휴게시간/);
  assert.match(report,/breakMinutes/);
});

test('personal sheet uses one merged signature block and a wider notes column',()=>{
  assert.match(report,/J3:L3/);
  assert.match(report,/J4:L4/);
  assert.match(report,/서명란 \(근로자 · 관리자\)/);
  assert.match(report,/\[11,6,12,16,10,10,10,10,10,7,7,8,34\]/);
  assert.match(report,/fromCol:9,toCol:10,toColOff:290000/);
  assert.match(report,/fromCol:10,fromColOff:290000,toCol:12/);
});

test('Excel creates drawing parts only when a real employee or admin signature exists',()=>{
  assert.match(report,/근로자 서명/);
  assert.match(report,/관리자 서명/);
  assert.match(report,/const pictures:SignaturePicture\[\]=\[\]/);
  assert.match(report,/if\(employeeSign\) pictures\.push/);
  assert.match(report,/if\(adminSign\) pictures\.push/);
  assert.match(report,/const hasDrawing=pictures\.length>0/);
  assert.match(report,/if\(hasDrawing\).*drawingMeta\.push/s);
  assert.match(report,/drawing\(meta\.pictures\)/);
  assert.match(report,/drawingRels\(meta\.pictures\)/);
  assert.match(report,/for\(const picture of meta\.pictures\).*pngBytes\(picture\.sign\.signature_data_url\)/s);
});

test('signoff tables are private service-only records',()=>{
  assert.match(migration,/monthly_employee_signoffs/);
  assert.match(migration,/monthly_admin_signoffs/);
  assert.match(migration,/enable row level security/);
  assert.match(migration,/revoke all on table public\.monthly_employee_signoffs from anon, authenticated/);
  assert.match(migration,/revoke all on table public\.monthly_admin_signoffs from anon, authenticated/);
});

test('PWA cache is bumped so installed apps receive month-end signoff UI',()=>{
  assert.match(build,/monthly-signoff\.js/);
  assert.match(build,/styles-monthly-signoff\.css/);
  assert.match(build,/attendance-management-v28-hardening-v11/);
});
