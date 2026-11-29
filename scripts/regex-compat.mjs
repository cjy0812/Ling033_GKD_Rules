import * as selector from '@gkd-kit/selector';
import * as tools from '@gkd-kit/tools';
import * as wasmMatches from '@gkd-kit/wasm_matches';

console.log('tools exports:', Object.keys(tools));
console.log('selector exports:', Object.keys(selector));
console.log('wasm_matches exports:', Object.keys(wasmMatches));
console.log('wasm_matches default type:', typeof wasmMatches.default);
console.log(
  'wasm_matches default keys:',
  wasmMatches.default && Object.keys(wasmMatches.default),
);

const selectorApi = selector.Selector;
console.log(
  'Selector own keys:',
  Object.getOwnPropertyNames(selectorApi ?? {}),
);
console.log(
  'Selector prototype keys:',
  Object.getOwnPropertyNames(selectorApi?.prototype ?? {}),
);
console.log(
  'Selector companion:',
  selectorApi?.Companion && Object.getOwnPropertyNames(selectorApi.Companion),
);
const compile = selectorApi?.compile ?? selectorApi?.Companion?.compile;
if (typeof compile !== 'function') {
  throw new Error(
    'No public Selector.compile API in installed @gkd-kit/selector@0.5.22',
  );
}

const patterns = [
  String.raw`\d+`,
  String.raw`\p{L}+`,
  String.raw`\p{IsHan}+`,
  String.raw`(?i)hello`,
  String.raw`(?s)a.*b`,
  String.raw`(?m)^foo$`,
  String.raw`(?<=foo)bar`,
  String.raw`(?<word>\w+)\k<word>`,
  String.raw`(\w+)\1`,
  String.raw`[a-z&&[^aeiou]]+`,
  String.raw`\h+\R\v*`,
  String.raw`\Q[a-z]+\E`,
  String.raw`a++`,
  String.raw`(?>ab|a)b`,
  String.raw`\b猫\b`,
  String.raw`\X`,
];
let passed = 0;
const failed = [];
for (const pattern of patterns) {
  const source = `[text~=${JSON.stringify(pattern)}]`;
  try {
    const result = compile.call(selectorApi, source);
    void result.value;
    passed++;
    console.log('REGEX_COMPILE_PASS', JSON.stringify(pattern));
  } catch (error) {
    failed.push(pattern);
    console.log('REGEX_COMPILE_FAIL', JSON.stringify(pattern), String(error));
  }
}
console.log(`REGEX_COMPILE_SUMMARY ${passed}/${patterns.length}`);
if (failed.length > 0) {
  throw new Error(
    `Kotlin regex patterns failed to compile: ${failed.join(', ')}`,
  );
}

for (const pattern of ['[', String.raw`\p{DefinitelyNotAProperty}`]) {
  let rejected = false;
  try {
    const result = compile.call(
      selectorApi,
      `[text~=${JSON.stringify(pattern)}]`,
    );
    void result.value;
  } catch {
    rejected = true;
  }
  if (!rejected)
    throw new Error(`Invalid regex unexpectedly accepted: ${pattern}`);
  console.log('INVALID_REGEX_REJECTED', JSON.stringify(pattern));
}
