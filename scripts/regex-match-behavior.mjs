import * as SelectorModule from '@gkd-kit/selector';
import * as WasmModule from '@gkd-kit/wasm_matches';
console.log('SELECTOR_EXPORTS', Object.keys(SelectorModule));
console.log('WASM_EXPORTS', Object.keys(WasmModule));
import { readFile, unlink } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

const fixtures = JSON.parse(await readFile(new URL('./regex-match-cases.json', import.meta.url), 'utf8'));

const { Selector } = SelectorModule;
const JsNodeAdapter = SelectorModule.JsNodeAdapter;
if (!Selector || !JsNodeAdapter) throw new Error('Expected Selector/JsNodeAdapter export missing');
class TextNodeAdapter extends JsNodeAdapter {
  getAttr(target, name) { return name === 'text' ? target.text : null; }
  getName() { return 'View'; }
  getChildCount(node) { return node.children.length; }
  getChild(node, index) { return node.children[index] ?? null; }
  getParent(node) { return node.parent ?? null; }
  getNodeKey(node) { return node.id; }
}

const adapter = new TextNodeAdapter();
const rows = [];
const failures = [];
let total = 0;
for (const fixture of fixtures) {
  const compiled = Selector.compile(`[text~=${JSON.stringify(fixture.pattern)}]`);
  const selector = compiled.value;
  for (const [input, expected] of fixture.cases) {
    total++;
    const candidate = { id: total, text: input, children: [] };
    const actual = Boolean(adapter.match(candidate, selector));
    rows.push({ name: fixture.name, pattern: fixture.pattern, input, expected, actual });
    if (actual !== expected) failures.push({ engine: 'Wasm', ...rows.at(-1) });
  }
}
const b64 = (v) => Buffer.from(v, 'utf8').toString('base64');
const payload = rows.map((r) => [r.name, r.pattern, r.input, String(r.expected)].map(b64).join('\t')).join('\n') + '\n';
const temp = `.temp/regex-match-${process.pid}.tsv`;
await Bun.write(temp, payload);
const java = spawnSync('java', ['scripts/RegexJvmMatchProbe.java', temp], { encoding: 'utf8' });
await unlink(temp);
if (java.status !== 0) {
  process.stderr.write(java.stdout ?? '');
  process.stderr.write(java.stderr ?? '');
  throw new Error('JVM regex behavior probe failed to execute');
}
const jvmRows = java.stdout.trim().split('\n').filter(Boolean).map((line) => {
  const [name, pattern, input, expected, actual] = line.split('\t').map((v) => Buffer.from(v, 'base64').toString('utf8'));
  return { name, pattern, input, expected: expected === 'true', actual: actual === 'true' };
});
if (jvmRows.length !== rows.length) throw new Error(`JVM returned ${jvmRows.length} results for ${rows.length} fixtures`);
for (let i = 0; i < rows.length; i++) {
  if (jvmRows[i].actual !== jvmRows[i].expected) failures.push({ engine: 'JVM', ...jvmRows[i] });
  if (rows[i].actual !== jvmRows[i].actual) failures.push({ engine: 'DIFFERENCE', wasm: rows[i], jvm: jvmRows[i] });
}
console.log(`MATCH_MATRIX_SUMMARY fixtures=${fixtures.length}, cases=${total}, wasm=${rows.filter(r => r.actual === r.expected).length}/${total}, jvm=${jvmRows.filter(r => r.actual === r.expected).length}/${total}, parity=${rows.filter((r,i) => r.actual === jvmRows[i].actual).length}/${total}`);
if (failures.length) {
  for (const failure of failures) console.error('MATCH_MATRIX_FAILURE', JSON.stringify(failure));
  process.exitCode = 1;
} else console.log('MATCH_MATRIX_PASS all expected results and cross-runtime results agree');
