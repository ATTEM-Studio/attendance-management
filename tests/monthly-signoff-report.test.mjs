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

test('unsigned Excel export warns once but remains downloadable with blank signature fields',()=>{
  assert.match(ui,/openUnsignedExcelWarning/);
  assert.match(ui,/서명 없이 다운로드/);
  assert.match(ui,/수기로 서명할 수 있습니다/);
  assert.match(report,/collectMonthlySignatures/);
  assert.match(report,/BLANK_SIGNATURE_DATA_URL/);
  assert.doesNotMatch(report,/validateMonthlySignatures/);
  assert.doesNotMatch(report,/월말 확인 서명이 완료된 뒤 Excel을 출력할 수 있습니다/);
});

test('blank signature fallback is a structurally valid PNG with correct CRCs',()=>{
  const match=report.match(/BLANK_SIGNATURE_DATA_URL='data:image\/png;base64,([^']+)'/);
  assert.ok(match,'blank signature PNG constant must exist');
  const bytes=Buffer.from(match[1],'base64');
  assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);

  const crc32=(buffer)=>{
    let crc=0xffffffff;
    for(const byte of buffer){
      crc^=byte;
      for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    return (crc^0xffffffff)>>>0;
  };
  let offset=8;
  let sawIEND=false;
  while(offset+12<=bytes.length){
    const length=bytes.readUInt32BE(offset);
    const type=bytes.subarray(offset+4,offset+8);
    const data=bytes.subarray(offset+8,offset+8+length);
    const expected=bytes.readUInt32BE(offset+8+length);
    assert.equal(crc32(Buffer.concat([type,data])),expected,'PNG chunk CRC must match');
    offset+=12+length;
    if(type.toString('ascii')==='IEND'){sawIEND=true;break;}
  }
  assert.equal(sawIEND,true);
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

test('each employee sheet reserves worker and manager signature areas and packages PNG drawings',()=>{
  assert.match(report,/근로자 서명/);
  assert.match(report,/관리자 서명/);
  assert.match(report,/drawingMeta/);
  assert.match(report,/xl\/drawings\/drawing/);
  assert.match(report,/xl\/media\//);
  assert.match(report,/pngBytes\(meta\.employeeSign\.signature_data_url\)/);
  assert.match(report,/pngBytes\(meta\.adminSign\.signature_data_url\)/);
  assert.match(report,/<drawing r:id="rId1"\/>/);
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
