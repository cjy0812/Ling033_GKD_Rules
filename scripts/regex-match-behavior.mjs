import { spawnSync } from 'node:child_process';
import { readFile, unlink } from 'node:fs/promises';

import WasmInit from '@gkd-kit/wasm_matches';

const wasmBytes = await readFile(
  'node_modules/@gkd-kit/wasm_matches/dist/mod.wasm',
);
const { exports: wasm } = await WasmInit(wasmBytes);
const fixtures = JSON.parse(
  await readFile(new URL('./regex-match-cases.json', import.meta.url), 'utf8'),
);
const rows = [];
const failures = [];
let total = 0;

for (const fixture of fixtures) {
  let matcher;
  try {
    matcher = wasm.toMatches(fixture.pattern);
  } catch (error) {
    failures.push({
      engine: 'Wasm',
      name: fixture.name,
      pattern: fixture.pattern,
      error: String(error),
    });
    continue;
  }
  if (typeof matcher !== 'function') {
    failures.push({
      engine: 'Wasm',
      name: fixture.name,
      pattern: fixture.pattern,
      error: `Expected matcher function, received ${typeof matcher}`,
    });
    continue;
  }
  for (const [
    input,
    expectedWasm,
    expectedJvm = expectedWasm,
  ] of fixture.cases) {
    total++;
    let actualWasm;
    try {
      actualWasm = Boolean(matcher(input));
    } catch (error) {
      failures.push({
        engine: 'Wasm',
        name: fixture.name,
        pattern: fixture.pattern,
        input,
        error: String(error),
      });
      continue;
    }
    const row = {
      name: fixture.name,
      pattern: fixture.pattern,
      input,
      expectedWasm,
      expectedJvm,
      actualWasm,
    };
    rows.push(row);
    if (actualWasm !== expectedWasm) failures.push({ engine: 'Wasm', ...row });
  }
}
if (rows.length !== total)
  throw new Error(
    `Wasm matcher returned ${rows.length} results for ${total} cases`,
  );

const encode = (value) => Buffer.from(value, 'utf8').toString('base64');
const payload =
  rows
    .map((row) =>
      [row.name, row.pattern, row.input, String(row.expectedJvm)]
        .map(encode)
        .join('\t'),
    )
    .join('\n') + '\n';
const temp = `.temp/regex-match-${process.pid}.tsv`;
await Bun.write(temp, payload);
const java = spawnSync('java', ['scripts/RegexJvmMatchProbe.java', temp], {
  encoding: 'utf8',
});
await unlink(temp);
if (java.status !== 0) {
  process.stderr.write(java.stdout ?? '');
  process.stderr.write(java.stderr ?? '');
  throw new Error('JVM regex behavior probe failed to execute');
}
const jvmRows = java.stdout
  .trim()
  .split('\n')
  .filter(Boolean)
  .map((line) => {
    const [name, pattern, input, expected, actual] = line
      .split('\t')
      .map((value) => Buffer.from(value, 'base64').toString('utf8'));
    return {
      name,
      pattern,
      input,
      expected: expected === 'true',
      actual: actual === 'true',
    };
  });
if (jvmRows.length !== rows.length)
  throw new Error(
    `JVM returned ${jvmRows.length} results for ${rows.length} cases`,
  );

let expectedDifferences = 0;
let observedDifferences = 0;
for (let index = 0; index < rows.length; index++) {
  const wasmRow = rows[index];
  const jvmRow = jvmRows[index];
  if (jvmRow.actual !== jvmRow.expected)
    failures.push({ engine: 'JVM', ...jvmRow });
  const expectedDifference = wasmRow.expectedWasm !== wasmRow.expectedJvm;
  const observedDifference = wasmRow.actualWasm !== jvmRow.actual;
  if (expectedDifference) expectedDifferences++;
  if (observedDifference) observedDifferences++;
  if (expectedDifference !== observedDifference) {
    failures.push({
      engine: 'DIFFERENCE',
      expectedDifference,
      observedDifference,
      wasm: wasmRow,
      jvm: jvmRow,
    });
  }
}
const wasmCorrect = rows.filter(
  (row) => row.actualWasm === row.expectedWasm,
).length;
const jvmCorrect = jvmRows.filter((row) => row.actual === row.expected).length;
console.log(
  `MATCH_MATRIX_SUMMARY fixtures=${fixtures.length}, cases=${total}, wasm=${wasmCorrect}/${total}, jvm=${jvmCorrect}/${total}, expected_platform_differences=${expectedDifferences}, observed_platform_differences=${observedDifferences}`,
);
if (failures.length > 0) {
  for (const failure of failures)
    console.error('MATCH_MATRIX_FAILURE', JSON.stringify(failure));
  process.exitCode = 1;
} else {
  console.log(
    'MATCH_MATRIX_PASS all engine expectations and known cross-runtime differences agree',
  );
}
