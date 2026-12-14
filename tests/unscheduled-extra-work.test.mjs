import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

const [domain,staff,admin,edge,migration,build]=await Promise.all([
  readFile(new URL('../baseline/domain.js',import.meta.url),'utf8'),
  readFile(new URL('../baseline/staff.js',import.meta.url),'utf8'),
  readFile(new URL('../baseline/admin-home.js',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/attendance-api/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../supabase/migrations/20261214174500_unscheduled_shift_starts_extra.sql',import.meta.url),'utf8'),
  readFile(new URL('../build.mjs',import.meta.url),'utf8'),
]);

test('attendance hero routes an unscheduled first shift to extra work',()=>{
  const context={Intl,Date};
  vm.createContext(context);
  vm.runInContext(domain,context);
  const unscheduled=context.attendanceHero(null,null,'2026-12-14');
  assert.equal(unscheduled.primaryAction,'start_extra');
  assert.equal(unscheduled.primaryLabel,'추가 근무 시작');
  assert.match(unscheduled.title,/추가 근무/);
  const scheduled=context.attendanceHero(null,{scheduledStart:'09:00',scheduledEnd:'18:00'},'2026-12-14');
  assert.equal(scheduled.primaryAction,'clock_in');
  assert.equal(scheduled.primaryLabel,'출근하기');
});

test('staff unscheduled primary action opens the required reason sheet',()=>{
  assert.match(staff,/hero\.primaryAction === 'start_extra' \? openExtraWorkConfirmSheet\(\)/);
  assert.match(staff,/추가 근무 사유를 먼저 남겨주세요/);
});

test('admin attendance control also routes no-schedule staff to extra work',()=>{
  assert.match(admin,/status: schedule \? '출근 전' : '일정 없음 · 추가근무 필요'/);
  assert.match(admin,/action: schedule \? 'clock_in' : 'start_extra'/);
  assert.match(admin,/label: schedule \? '출근 처리' : '추가근무 시작'/);
});

test('database blocks ordinary clock-in without a schedule and allows first extra session when unscheduled',()=>{
  assert.match(migration,/raise exception 'unscheduled_requires_extra'/);
  assert.match(migration,/if v_completed_today = 0 and v_schedule\.id is not null then/);
  assert.match(migration,/coalesce\(max\(session_no\),0\) \+ 1/);
  assert.match(migration,/session_type,\n      clock_in/);
  assert.match(migration,/'extra'/);
});

test('API returns a clear stale-client message for unscheduled ordinary clock-in',()=>{
  assert.match(edge,/unscheduled_requires_extra:'오늘 배정된 근무표가 없어 추가 근무로 시작해야 합니다\.'/);
});

test('PWA cache advances so installed apps receive the routing fix',()=>{
  assert.match(build,/attendance-management-v28-hardening-v10/);
});
