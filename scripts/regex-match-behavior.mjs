import * as SelectorModule from '@gkd-kit/selector';
import * as WasmModule from '@gkd-kit/wasm_matches';
import { readFile } from 'node:fs/promises';

console.log('SELECTOR_EXPORTS', Object.keys(SelectorModule));
console.log('SELECTOR_STATIC', Object.getOwnPropertyNames(SelectorModule.Selector ?? {}));
console.log('SELECTOR_PROTO', Object.getOwnPropertyNames(SelectorModule.Selector?.prototype ?? {}));
console.log('UPDATE_WASM_SOURCE', String(SelectorModule.updateWasmToMatches).slice(0, 2000));
console.log('WASM_DEFAULT_TYPE', typeof WasmModule.default);
console.log('WASM_DEFAULT_KEYS', Object.keys(WasmModule.default ?? {}));

const fixtures = JSON.parse(await readFile(new URL('./regex-match-cases.json', import.meta.url), 'utf8'));
console.log('BEHAVIOR_FIXTURE_COUNT', fixtures.length);
throw new Error('Inspect published selector runtime API before implementing behavior probe');
