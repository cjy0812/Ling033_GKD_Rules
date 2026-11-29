import * as SelectorModule from '@gkd-kit/selector';
import WasmInit from '@gkd-kit/wasm_matches';
console.log('SELECTOR_COMPANION_STATIC', Object.getOwnPropertyNames(SelectorModule.Selector.Companion ?? {}));
console.log('SELECTOR_COMPANION_PROTO', Object.getOwnPropertyNames(Object.getPrototypeOf(SelectorModule.Selector.Companion ?? {})));
const wasm = await WasmInit();
console.log('WASM_INITIALIZED_EXPORTS', Object.keys(wasm ?? {}));
console.log('WASM_TO_MATCHES', typeof wasm?.to_matches, typeof wasm?.toMatches);
throw new Error('Inspect initialized Wasm matcher ABI before invoking it');
