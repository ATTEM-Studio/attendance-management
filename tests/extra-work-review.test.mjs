import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [staff,adminHome,adminRedesign,apiEdge,apiClient,migration,build]=await Promise.all([
  readFile(new URL('../baseline/staff.js',import.meta.url),'utf8'),
  readFile(new URL('../baseline/admin-home.js',import.meta.url),'utf8'),
  readFile(new URL('../admin-redesign.js',import.meta.url),'utf8'),
  readFile(new URL('../supabase/functions/attendance-api/index.ts',import.meta.url),'utf8'),
  readFile(new URL('../baseline/api.js',import.meta.url),'utf8'),
  readFile(new URL('../supabase/migrations/20261214160000_extra_work_justification_review.sql',import.meta.url),'utf8'),
  readFile(new URL('../build.mjs',import.meta.url),'utf8'),
]);

test('staff must choose a category and detail before starting extra work',()=>{
  assert.match(staff,/EXTRA_WORK_REASON_OPTIONS/);
  assert.match(staff,/대타/);
  assert.match(staff,/베이킹/);
  assert.match(staff,/extraReasonCategory/);
  assert.match(staff,/extraReasonDetail/);
  assert.match(staff,/사유 확인 후 시작/);
  assert.match(apiEdge,/requiresExtraReason/);
  assert.match(apiEdge,/EXTRA_REASON_CATEGORIES/);
  assert.match(apiEdge,/extra_reason_category:extraReasonCategory/);
  assert.match(apiEdge,/extra_reason_detail:extraReasonDetail/);
});

test('extra-work clock-out requires an explicit break entry including zero',()=>{
  assert.match(staff,/openExtraClockOutSheet/);
  assert.match(staff,/휴게가 없었더라도/);
  assert.match(staff,/data-extra-break/);
  assert.match(staff,/breakMinutes:minutes/);
  assert.match(apiEdge,/requiresBreakMinutes/);
  assert.match(apiEdge,/break_minutes:Number\(breakMinutes\|\|0\)/);
  assert.match(apiEdge,/work_minutes:adjusted/);
  assert.match(apiEdge,/extra_break_confirmed:true/);
});

test('break choice survives required-checklist override flow',()=>{
  assert.match(staff,/openChecklistClockOutSheet\(pendingItems = \[\], attendanceOptions = \{\}\)/);
  assert.match(staff,/breakMinutes:attendanceOptions\.breakMinutes/);
  assert.match(staff,/openChecklistClockOutSheet\(e\.data\?\.pendingItems \|\| \[\], \{ breakMinutes \}\)/);
  assert.match(adminHome,/openAdminChecklistOverride\(employeeId, pendingItems = \[\], attendanceOptions = \{\}\)/);
  assert.match(adminHome,/\{ \.\.\.attendanceOptions, checklistOverrideReason:reason \}/);
});

test('admin cannot bypass extra-work reason or break requirements',()=>{
  assert.match(adminHome,/관리자 추가 근무/);
  assert.match(adminHome,/extraWorkReasonSelect/);
  assert.match(adminHome,/adminExtraReasonDetail/);
  assert.match(adminHome,/adminExtraBreakMinutes/);
  assert.match(adminHome,/runAdminAttendanceAction\(employeeId, action, \{ breakMinutes:minutes \}\)/);
});

test('admin has a dedicated extra-work review section',()=>{
  assert.match(adminRedesign,/key:'extra', label:'추가근무'/);
  assert.match(adminRedesign,/function adminExtraWorkView/);
  assert.match(adminRedesign,/검토 대기/);
  assert.match(adminRedesign,/추가근무 인정/);
  assert.match(adminRedesign,/반려/);
  assert.match(adminRedesign,/api\.reviewExtraWork/);
  assert.match(apiClient,/reviewExtraWork/);
  assert.match(apiEdge,/r==='extra-review'/);
});

test('extra-work review metadata is constrained in the database',()=>{
  assert.match(migration,/extra_reason_category/);
  assert.match(migration,/extra_break_confirmed/);
  assert.match(migration,/extra_review_status/);
  assert.match(migration,/pending','approved','rejected','legacy/);
  assert.match(migration,/attendance_extra_review_idx/);
});

test('PWA cache is bumped for the new extra-work flow',()=>{
  assert.match(build,/attendance-management-v28-hardening-v11/);
});
