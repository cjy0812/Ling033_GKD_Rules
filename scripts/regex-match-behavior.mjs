import { readFile } from 'node:fs/promises';
import * as SelectorModule from '@gkd-kit/selector';
import WasmInit from '@gkd-kit/wasm_matches';
const wasmBytes = await readFile('node_modules/@gkd-kit/wasm_matches/dist/mod.wasm');
const { exports: wasm } = await WasmInit(wasmBytes);
console.log('TO_MATCHES_LENGTH', wasm.toMatches.length);
for (const args of [['\\\\d+', 'abc'], ['abc', '\\\\d+'], ['\\\\d+'], []]) {
  try {
    const value = wasm.toMatches(...args);
    console.log('TO_MATCHES_PROBE', JSON.stringify(args), typeof value, String(value), value === true, value === false);
  } catch (error) {
    console.log('TO_MATCHES_PROBE_ERROR', JSON.stringify(args), String(error));
  }
}
const T = SelectorModule.Transform;
console.log('TRANSFORM_CTOR', String(T).slice(0, 3000));
for (const key of Object.getOwnPropertyNames(T.prototype)) {
  if (key !== 'constructor') console.log('TRANSFORM_METHOD', key, String(T.prototype[key]).slice(0, 1200));
}
console.log('MATCHOPTION_CTOR', String(SelectorModule.MatchOption).slice(0, 1200));
throw new Error('Inspect matcher call signature');
