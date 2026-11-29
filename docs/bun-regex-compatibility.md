# Bun Canary / Kotlin Regex Compatibility

This repository validates regexes through the pinned `@gkd-kit/tools@0.8.0` dependency, which uses `@gkd-kit/selector@0.5.22` and `@gkd-kit/wasm_matches@0.0.1`.

## Test layers

1. **Syntax matrix** — `scripts/regex-compat.mjs` passes 24 patterns through the real subscription checker. Six required portable patterns must compile; optional platform-specific patterns are reported rather than silently treated as portable.
2. **JVM reference matrix** — `scripts/RegexJvmProbe.java` checks the same syntax set using OpenJDK `java.util.regex.Pattern`.
3. **Match behavior matrix** — `scripts/regex-match-behavior.mjs` initializes the exact locked Kotlin/Wasm binary and calls its exported `toMatches(pattern)` factory. It compares each resulting matcher against JVM `Pattern.matcher(input).matches()`, using shared fixtures in `scripts/regex-match-cases.json`.
4. **Subscription integration** — the normal Bun build runs `checkSubscription()` over the complete real subscription.

## Latest recorded behavior matrix

- 30 patterns, 66 input cases.
- Kotlin/Wasm: 66/66 expected results.
- JVM: 66/66 expected results.
- One explicitly modeled runtime difference: `\\b猫\\b` against `猫` matches in the current Kotlin/Wasm implementation but not in default JVM `Pattern` mode. The test asserts this difference instead of hiding it or forcing both engines to agree.
- Matching is whole-input matching, not substring search. The JVM reference therefore uses `Matcher.matches()`, matching Kotlin Regex `matches` semantics.

## Syntax differences already found

The syntax-only matrix reports six patterns accepted by the JVM reference but rejected by the current Kotlin/Wasm validator:

- `\\p{IsHan}`
- `\\p{sc=Han}`
- `\\p{InCJK_Unified_Ideographs}`
- `\\p{IsLatin}`
- `\\N{LATIN CAPITAL LETTER A}`
- `\\p{N}`
- `\\X`

These are platform compatibility differences, not Bun runtime failures. The current subscription passes its real GKD validation.

## Scope and limitations

- The JVM reference is OpenJDK `java.util.regex.Pattern`, not a device farm of Android API levels.
- The behavior fixtures are representative regression cases, not an exhaustive proof of all Kotlin/JVM regex semantics.
- This test isolates the actual Kotlin/Wasm regex matcher used by the selector dependency. Full subscription integration is separately covered by `bun run build`.
- Java is installed only in CI as a reference oracle; it is not a project runtime or package dependency.
