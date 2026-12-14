import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const [demo,report,build]=await Promise.all([
  readFile(new URL('../demo-mode.js',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/attendance-demo-report/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../build.mjs',import.meta.url),'utf8'),
]);

test('demo mode javascript is syntactically valid and uses a dedicated demo token',()=>{
  assert.doesNotThrow(()=>new vm.Script(demo));
  assert.match(demo,/DEMO_KEY='attendance-demo-sandbox-v2'/);
  assert.match(demo,/startsWith\('demo:'\)/);
});

test('login exposes only a small demo entry and supports role switching',()=>{
  assert.match(demo,/b\.textContent='체험 모드'/);
  assert.match(demo,/demo-login-entry/);
  assert.match(demo,/data-dr="staff"/);
  assert.match(demo,/data-dr="admin"/);
  assert.match(demo,/월말 서명 체험/);
});

test('demo tokens are intercepted before production request helpers',()=>{
  assert.match(demo,/request=async function\(path,opt\).*demoToken\(opt\.token\)\?demoReq/s);
  assert.match(demo,/externalRequest=async function\(base,opt\).*demoToken\(opt\.token\)\?demoExt/s);
  assert.match(demo,/체험 모드에서는 운영 서버 호출을 차단했습니다/);
  assert.match(demo,/localStorage\.setItem\(DEMO_KEY/);
});

test('sandbox supports attendance, unscheduled extra work, signoff and community locally',()=>{
  assert.match(demo,/action==='start_extra'/);
  assert.match(demo,/오늘 배정된 근무표가 없어 추가 근무로 시작해야 합니다/);
  assert.match(demo,/action==='clock_out'/);
  assert.match(demo,/sign_staff/);
  assert.match(demo,/sign_admin/);
  assert.match(demo,/attendance-community/);
});

test('demo Excel generator is stateless and does not create a database client',()=>{
  assert.doesNotMatch(report,/createClient/);
  assert.doesNotMatch(report,/\bdb\./);
  assert.match(report,/req\.method!=='POST'/);
  assert.match(report,/dataUrlOk/);
  assert.match(report,/rawEmployees\.length>20/);
  assert.match(report,/build\(store,month,employees,schedules,attendance/);
});

test('demo Excel generator accepts unsigned exports without generating fake signature drawings',()=>{
  assert.doesNotMatch(report,/BLANK_SIGNATURE_DATA_URL/);
  assert.match(report,/const hasDrawing=pictures\.length>0/);
  assert.match(report,/signature_data_url/);
  assert.doesNotMatch(report,/모든 체험 근로자 서명이 필요합니다/);
  assert.doesNotMatch(report,/관리자 체험 서명을 확인해 주세요/);
});

test('build ships demo assets and refreshes installed PWA cache',()=>{
  assert.match(build,/demo-mode\.js/);
  assert.match(build,/styles-demo-mode\.css/);
  assert.match(build,/attendance-management-v28-hardening-v11/);
});
