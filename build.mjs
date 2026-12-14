import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const BASE_DIR = new URL('./baseline/', import.meta.url);
const OUT = new URL('./dist/', import.meta.url);
const PRODUCT_NAME = '근태관리';
const PRODUCT_DESCRIPTION = '직원 근무 일정과 출퇴근을 관리하는 근태관리 시스템';
const LEGACY_REPLACEMENTS = [
  ['\uafc8\uce74\ud398 \u00b7 \uadfc\ud0dc\uae30\ub85d\ubd80', PRODUCT_NAME],
  ['\uafc8\uce74\ud398 \ud558\ub2e8\uc9c0\uc810', PRODUCT_NAME],
  ['\uafc8\uce74\ud398 \ud558\ub2e8\uc810', PRODUCT_NAME],
  ['\uafc8\uce74\ud398', PRODUCT_NAME],
  ['\ud558\ub2e8\uc9c0\uc810', '매장'],
  ['\ud558\ub2e8\uc810', '매장'],
  ['근태기록부', PRODUCT_NAME],
];
const BASE_FILES = [
  'styles-base-a.css',
  'styles-base-b.css',
  'styles-panels-a.css',
  'styles-panels-b.css',
  'styles-checklist.css',
  'domain.js',
  'api.js',
  'core.js',
  'staff.js',
  'admin-home.js',
  'admin-schedule.js',
  'admin-task.js',
  'admin-checklist.js',
  'admin-correction.js',
  'boot.js',
  'manifest.webmanifest',
  'icons/icon.svg',
];

function neutralizeLegacyBranding(content) {
  return LEGACY_REPLACEMENTS.reduce((result, [legacy, replacement]) => result.replaceAll(legacy, replacement), content);
}

function neutralizeRuntimeStoreNameReferences(content) {
  return content
    .replaceAll("esc(state?.storeName || '근태관리')", 'esc(displayStoreName())')
    .replaceAll('esc(state.storeName)', 'esc(displayStoreName())')
    .replaceAll("state?.storeName || '근태관리'", 'displayStoreName()');
}

async function readBaseline(route = '') {
  const file = route || 'index.html';
  return readFile(new URL(file, BASE_DIR), 'utf8');
}

async function writeOut(file, content) {
  const target = path.join(OUT.pathname, file);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content);
}

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

for (const file of BASE_FILES) {
  let content = neutralizeLegacyBranding(await readBaseline(file));
  if (file.endsWith('.js')) content = neutralizeRuntimeStoreNameReferences(content);
  if (file === 'manifest.webmanifest') {
    const manifest = JSON.parse(content);
    manifest.name = PRODUCT_NAME;
    manifest.short_name = PRODUCT_NAME;
    manifest.description = PRODUCT_DESCRIPTION;
    content = `${JSON.stringify(manifest, null, 2)}\n`;
  }
  await writeOut(file, content);
}

let index = neutralizeLegacyBranding(await readBaseline());
index = index
  .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${PRODUCT_DESCRIPTION}">`)
  .replace(/<meta name="apple-mobile-web-app-title" content="[^"]*">/, `<meta name="apple-mobile-web-app-title" content="${PRODUCT_NAME}">`)
  .replace(/<title>[^<]*<\/title>/, `<title>${PRODUCT_NAME}</title>`);
if (!index.includes('/styles-admin-redesign.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-admin-redesign.css"></head>');
}
if (!index.includes('/styles-admin-date-tools.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-admin-date-tools.css"></head>');
}
if (!index.includes('/styles-multi-shift.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-multi-shift.css"></head>');
}
if (!index.includes('/styles-staff-calendar.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-staff-calendar.css"></head>');
}
if (!index.includes('/styles-staff-time-overview.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-staff-time-overview.css"></head>');
}
if (!index.includes('/styles-community.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-community.css"></head>');
}
if (!index.includes('/styles-monthly-signoff.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-monthly-signoff.css"></head>');
}
if (!index.includes('/styles-demo-mode.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-demo-mode.css"></head>');
}
if (!index.includes('/styles-schedule-import.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-schedule-import.css"></head>');
}
if (!index.includes('/styles-stale-attendance.css')) {
  index = index.replace('</head>', '<link rel="stylesheet" href="/styles-stale-attendance.css"></head>');
}
if (!index.includes('/admin-redesign.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/admin-redesign.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/admin-date-tools.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/admin-date-tools.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/admin-stale-attendance.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/admin-stale-attendance.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/checklist-presets-data.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/checklist-presets-data.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/checklist-presets.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/checklist-presets.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/multi-shift.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/multi-shift.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/staff-calendar.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/staff-calendar.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/staff-time-overview.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/staff-time-overview.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/community.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/community.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/monthly-signoff.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/monthly-signoff.js"></script><script src="/boot.js"></script>');
}
if (!index.includes('/demo-mode.js')) {
  index = index.replace('<script src="/boot.js"></script>', '<script src="/demo-mode.js"></script><script src="/boot.js"></script>');
}
for (const script of ['/vendor/xlsx.full.min.js','/schedule-import-core.js','/schedule-import.js']) {
  if (!index.includes(script)) index = index.replace('<script src="/boot.js"></script>', `<script src="${script}"></script><script src="/boot.js"></script>`);
}
await writeOut('index.html', index);

let core = await readFile(path.join(OUT.pathname, 'core.js'), 'utf8');
const adminResetLine = "  if (typeof adminHomeTab !== 'undefined') adminHomeTab = 'overview';";
const sectionResetLine = "  if (typeof adminSection !== 'undefined') adminSection = 'today';";
if (core.includes(adminResetLine) && !core.includes(sectionResetLine)) {
  core = core.replace(adminResetLine, `${adminResetLine}\n${sectionResetLine}`);
}
const storeNameHelper = `function displayStoreName(value = state?.storeName) {\n  const name = String(value || '').trim();\n  const legacyMarkers = ['\\uafc8\\uce74\\ud398','\\ud558\\ub2e8\\uc9c0\\uc810','\\ud558\\ub2e8\\uc810'];\n  return !name || legacyMarkers.some((marker) => name.includes(marker)) ? '${PRODUCT_NAME}' : name;\n}\n`;
if (!core.includes('function displayStoreName(')) {
  core = core.replace('function topbar(', `${storeNameHelper}\nfunction topbar(`);
}
await writeOut('core.js', core);

let adminRedesign = neutralizeLegacyBranding(await readFile(new URL('./admin-redesign.js', import.meta.url), 'utf8'));
adminRedesign = neutralizeRuntimeStoreNameReferences(adminRedesign);
adminRedesign = adminRedesign.replaceAll("'체크리스트 없음'", "''");
await writeOut('admin-redesign.js', adminRedesign);
await writeOut('styles-admin-redesign.css', await readFile(new URL('./styles-admin-redesign.css', import.meta.url), 'utf8'));
await writeOut('admin-date-tools.js', await readFile(new URL('./admin-date-tools.js', import.meta.url), 'utf8'));
await writeOut('styles-admin-date-tools.css', await readFile(new URL('./styles-admin-date-tools.css', import.meta.url), 'utf8'));
await writeOut('checklist-presets-data.js', await readFile(new URL('./checklist-presets-data.js', import.meta.url), 'utf8'));
await writeOut('checklist-presets.js', await readFile(new URL('./checklist-presets.js', import.meta.url), 'utf8'));
await writeOut('multi-shift.js', await readFile(new URL('./multi-shift.js', import.meta.url), 'utf8'));
await writeOut('styles-multi-shift.css', await readFile(new URL('./styles-multi-shift.css', import.meta.url), 'utf8'));
await writeOut('staff-calendar.js', await readFile(new URL('./staff-calendar.js', import.meta.url), 'utf8'));
await writeOut('styles-staff-calendar.css', await readFile(new URL('./styles-staff-calendar.css', import.meta.url), 'utf8'));
await writeOut('staff-time-overview.js', await readFile(new URL('./staff-time-overview.js', import.meta.url), 'utf8'));
await writeOut('styles-staff-time-overview.css', await readFile(new URL('./styles-staff-time-overview.css', import.meta.url), 'utf8'));
await writeOut('community.js', await readFile(new URL('./community.js', import.meta.url), 'utf8'));
await writeOut('styles-community.css', await readFile(new URL('./styles-community.css', import.meta.url), 'utf8'));
await writeOut('monthly-signoff.js', await readFile(new URL('./monthly-signoff.js', import.meta.url), 'utf8'));
await writeOut('styles-monthly-signoff.css', await readFile(new URL('./styles-monthly-signoff.css', import.meta.url), 'utf8'));
await writeOut('demo-mode.js', await readFile(new URL('./demo-mode.js', import.meta.url), 'utf8'));
await writeOut('styles-demo-mode.css', await readFile(new URL('./styles-demo-mode.css', import.meta.url), 'utf8'));
await writeOut('schedule-import-core.js', await readFile(new URL('./schedule-import-core.js', import.meta.url), 'utf8'));
await writeOut('schedule-import.js', await readFile(new URL('./schedule-import.js', import.meta.url), 'utf8'));
await writeOut('styles-schedule-import.css', await readFile(new URL('./styles-schedule-import.css', import.meta.url), 'utf8'));
await writeOut('admin-stale-attendance.js', await readFile(new URL('./admin-stale-attendance.js', import.meta.url), 'utf8'));
await writeOut('styles-stale-attendance.css', await readFile(new URL('./styles-stale-attendance.css', import.meta.url), 'utf8'));
await writeOut('vendor/xlsx.full.min.js', await readFile(new URL('./node_modules/xlsx/dist/xlsx.full.min.js', import.meta.url), 'utf8'));

const shell = [
  '/',
  ...BASE_FILES.map((file) => `/${file}`),
  '/styles-admin-redesign.css',
  '/admin-redesign.js',
  '/styles-admin-date-tools.css',
  '/admin-date-tools.js',
  '/checklist-presets-data.js',
  '/checklist-presets.js',
  '/multi-shift.js',
  '/styles-multi-shift.css',
  '/staff-calendar.js',
  '/styles-staff-calendar.css',
  '/staff-time-overview.js',
  '/styles-staff-time-overview.css',
  '/community.js',
  '/styles-community.css',
  '/monthly-signoff.js',
  '/styles-monthly-signoff.css',
  '/demo-mode.js',
  '/styles-demo-mode.css',
  '/vendor/xlsx.full.min.js',
  '/schedule-import-core.js',
  '/schedule-import.js',
  '/styles-schedule-import.css',
  '/admin-stale-attendance.js',
  '/styles-stale-attendance.css',
];
const sw = `const CACHE='attendance-management-v28-hardening-v11';const SHELL=${JSON.stringify(shell)};self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);if(u.origin!==location.origin)return;e.respondWith(fetch(e.request).then(r=>{const x=r.clone();caches.open(CACHE).then(c=>c.put(e.request,x));return r}).catch(()=>caches.match(e.request)))})\n`;
await writeOut('sw.js', sw);

console.log('Built generic Attendance Management v28 hardening build into dist/');
