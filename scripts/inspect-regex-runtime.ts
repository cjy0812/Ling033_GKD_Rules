import { Selector } from '@gkd-kit/selector';
import * as tools from '@gkd-kit/tools';
import * as selector from '@gkd-kit/selector';
import * as wasmMatches from '@gkd-kit/wasm_matches';

console.log('tools exports:', Object.keys(tools));
console.log('selector exports:', Object.keys(selector));
console.log('wasm_matches exports:', Object.keys(wasmMatches));
console.log('wasm_matches default type:', typeof wasmMatches.default);
console.log('wasm_matches default keys:', wasmMatches.default && Object.keys(wasmMatches.default as object));
console.log('Selector static methods:', Object.getOwnPropertyNames(Selector));

const patterns = [
  String.raw`\\d+`,
  String.raw`\\p{L}+`,
  String.raw`\\p{IsHan}+`,
  String.raw`(?i)hello`,
  String.raw`(?s)a.*b`,
  String.raw`(?m)^foo$`,
  String.raw`(?<=foo)bar`,
  String.raw`(?<word>\\w+)\\k<word>`,
  String.raw`(\\w+)\\1`,
  String.raw`[a-z&&[^aeiou]]+`,
  String.raw`\\h+\\R\\v*`,
  String.raw`\\Q[a-z]+\\E`,
  String.raw`a++`,
  String.raw`(?>ab|a)b`,
  String.raw`\\b猫\\b`,
  String.raw`\\X`,
];
let passed = 0;
for (const pattern of patterns) {
  const source = `[text~=${JSON.stringify(pattern)}]`;
  try {
    Selector.compile(source).value;
    passed++;
    console.log('REGEX_COMPILE_PASS', JSON.stringify(pattern));
  } catch (error) {
    console.log('REGEX_COMPILE_FAIL', JSON.stringify(pattern), String(error));
  }
}
console.log(`REGEX_COMPILE_SUMMARY ${passed}/${patterns.length}`);

for (const pattern of [String.raw`[`, String.raw`\\p{DefinitelyNotAProperty}`]) {
  try {
    Selector.compile(`[text~=${JSON.stringify(pattern)}]`).value;
    throw new Error(`Invalid regex unexpectedly accepted: ${pattern}`);
  } catch (error) {
    if (String(error).includes('unexpectedly accepted')) throw error;
    console.log('INVALID_REGEX_REJECTED', JSON.stringify(pattern));
  }
}
