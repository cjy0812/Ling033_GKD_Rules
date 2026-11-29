import { readdir, readFile } from 'node:fs/promises';
import * as SelectorModule from '@gkd-kit/selector';
import WasmInit from '@gkd-kit/wasm_matches';
console.log('WASM_DIST_FILES', await readdir('node_modules/@gkd-kit/wasm_matches/dist'));
console.log('WASM_INSTANTIATE_SOURCE', (await readFile('node_modules/@gkd-kit/wasm_matches/dist/instantiate.mjs', 'utf8')).slice(0, 12000));
console.log('SELECTOR_PROTO_MATCH_SOURCE', String(SelectorModule.Selector.prototype.match).slice(0, 4000));
console.log('SELECTOR_PROTO_CONTEXT_SOURCE', String(SelectorModule.Selector.prototype.matchContext).slice(0, 4000));
throw new Error('Inspect exact matcher implementation and wasm input');
