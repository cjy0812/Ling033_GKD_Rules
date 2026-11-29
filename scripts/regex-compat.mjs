import { checkSubscription } from '@gkd-kit/tools';

import subscription from '../src/subscription';

const app = subscription.apps.find((item) =>
  item.groups?.some((group) => group.rules?.length > 0),
);
const group = app?.groups.find((item) => item.rules?.length > 0);
const rule = group?.rules[0];
if (!app || !group || !rule) {
  throw new Error(
    'Cannot locate a real app/group/rule fixture in this subscription',
  );
}

const patterns = [
  { name: 'digit class', pattern: String.raw`\d+`, required: true },
  {
    name: 'Unicode general category',
    pattern: String.raw`\p{L}+`,
    required: true,
  },
  {
    name: 'Unicode script/block alias',
    pattern: String.raw`\p{IsHan}+`,
    required: false,
  },
  {
    name: 'inline case-insensitive flag',
    pattern: String.raw`(?i)hello`,
    required: true,
  },
  { name: 'dot-all flag', pattern: String.raw`(?s)a.*b`, required: true },
  { name: 'multiline flag', pattern: String.raw`(?m)^foo$`, required: true },
  { name: 'lookbehind', pattern: String.raw`(?<=foo)bar`, required: true },
  {
    name: 'named capture and backreference',
    pattern: String.raw`(?<word>\w+)\k<word>`,
    required: false,
  },
  {
    name: 'numbered backreference',
    pattern: String.raw`(\w+)\1`,
    required: false,
  },
  {
    name: 'character class intersection',
    pattern: String.raw`[a-z&&[^aeiou]]+`,
    required: false,
  },
  {
    name: 'horizontal/vertical whitespace and linebreak',
    pattern: String.raw`\h+\R\v*`,
    required: false,
  },
  {
    name: 'quoted literal region',
    pattern: String.raw`\Q[a-z]+\E`,
    required: false,
  },
  { name: 'possessive quantifier', pattern: String.raw`a++`, required: false },
  { name: 'atomic group', pattern: String.raw`(?>ab|a)b`, required: false },
  {
    name: 'Unicode word boundary',
    pattern: String.raw`\b猫\b`,
    required: false,
  },
  { name: 'grapheme cluster', pattern: String.raw`\X`, required: false },
];
patterns.push(
  {
    name: 'Unicode number category',
    pattern: String.raw`\p{N}+`,
    required: false,
  },
  {
    name: 'Unicode script property',
    pattern: String.raw`\p{sc=Han}+`,
    required: false,
  },
  {
    name: 'Unicode CJK block property',
    pattern: String.raw`\p{InCJK_Unified_Ideographs}+`,
    required: false,
  },
  {
    name: 'Unicode Latin script alias',
    pattern: String.raw`\p{IsLatin}+`,
    required: false,
  },
  {
    name: 'absolute input anchors',
    pattern: String.raw`\Afoo\z`,
    required: false,
  },
  {
    name: 'previous-match anchor',
    pattern: String.raw`\Gfoo`,
    required: false,
  },
  {
    name: 'control-character escape',
    pattern: String.raw`\cA`,
    required: false,
  },
  {
    name: 'named Unicode character',
    pattern: String.raw`\N{LATIN CAPITAL LETTER A}`,
    required: false,
  },
  {
    name: 'comments mode',
    pattern: String.raw`(?x)a # comment
 b`,
    required: false,
  },
);

function checkPattern(pattern) {
  const candidate = {
    ...subscription,
    apps: [
      {
        ...app,
        groups: [
          {
            ...group,
            rules: [
              {
                ...rule,
                matches: `[text~=${JSON.stringify(pattern)}]`,
              },
            ],
          },
        ],
      },
    ],
  };
  checkSubscription(candidate);
}

const results = [];
for (const test of patterns) {
  try {
    checkPattern(test.pattern);
    results.push({ ...test, passed: true });
    console.log('REGEX_PASS', test.name, JSON.stringify(test.pattern));
  } catch (error) {
    results.push({ ...test, passed: false, error: String(error) });
    console.log(
      'REGEX_FAIL',
      test.name,
      JSON.stringify(test.pattern),
      String(error),
    );
  }
}

const requiredFailures = results.filter(
  (item) => item.required && !item.passed,
);
const optionalFailures = results.filter(
  (item) => !item.required && !item.passed,
);
console.log(
  `REGEX_SUMMARY required=${results.filter((item) => item.required && item.passed).length}/${results.filter((item) => item.required).length}, optional=${results.filter((item) => item.passed && !item.required).length}/${results.filter((item) => !item.required).length}`,
);
if (requiredFailures.length > 0) {
  throw new Error(
    `Required portable Kotlin regex cases failed: ${requiredFailures.map((item) => item.name).join(', ')}`,
  );
}

for (const pattern of ['[', String.raw`\p{DefinitelyNotAProperty}`]) {
  let rejected = false;
  try {
    checkPattern(pattern);
  } catch {
    rejected = true;
  }
  if (!rejected)
    throw new Error(`Invalid regex unexpectedly accepted: ${pattern}`);
  console.log('INVALID_REGEX_REJECTED', JSON.stringify(pattern));
}

if (optionalFailures.length > 0) {
  console.log(
    'PLATFORM_DIFFERENCES',
    optionalFailures.map((item) => item.name).join(', '),
  );
}
