import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

for (const exporter of ['attendance-report', 'attendance-demo-report']) {
  test(exporter + ' emits signed worksheet parts in SpreadsheetML order', async () => {
    const source = await readFile(new URL('../supabase/functions/' + exporter + '/index.ts', import.meta.url), 'utf8');
    const declaration = source.split('\n').find(line => line.startsWith('const sheet='));
    assert.ok(declaration, 'worksheet template must exist');
    const render = new Function(declaration.replace(/^const sheet=\([^)]*\)=>/, 'return (rows,merges,widths,freeze,dim,drawing=false)=>'))();
    const args = [['<row r="1"/>'], ['J4:L4'], [14], 0, 'A1:M4'];
    const parts = signed => Array.from(render(...args, signed).matchAll(/<(pageMargins|pageSetup|headerFooter|drawing)\b/g), m => m[1]);
    const printSettings = ['pageMargins', 'pageSetup', 'headerFooter'];
    assert.deepEqual(parts(false), printSettings);
    assert.deepEqual(parts(true), [...printSettings, 'drawing']);
  });
}
