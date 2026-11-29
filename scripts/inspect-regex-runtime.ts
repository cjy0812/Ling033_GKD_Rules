import * as tools from '@gkd-kit/tools';
import * as selector from '@gkd-kit/selector';
import * as wasmMatches from '@gkd-kit/wasm_matches';

console.log('tools exports:', Object.keys(tools));
console.log('selector exports:', Object.keys(selector));
console.log('wasm_matches exports:', Object.keys(wasmMatches));
console.log('wasm_matches default type:', typeof wasmMatches.default);
console.log(
  'wasm_matches default keys:',
  wasmMatches.default && Object.keys(wasmMatches.default as object),
);
console.log(
  'Selector static methods:',
  Object.getOwnPropertyNames(selector.Selector),
);
