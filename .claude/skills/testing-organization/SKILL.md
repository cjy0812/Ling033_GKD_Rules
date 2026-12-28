---
name: testing-organization
description: Organize and maintain this repository's Bun tests by execution boundary. Use when adding, moving, splitting, or reviewing unit, integration, Git Hook E2E tests, fixtures, or test-only helpers.
---

# Testing Organization

## Core principles

- Organize tests by **what they exercise and what they depend on**, not merely by the production module's filename.
- Keep the test suite close to the simplest useful structure. Do not create layers or helper abstractions without a concrete reuse or isolation benefit.
- Keep test-only code out of production `scripts/` when it is not part of a user-facing or maintenance command.
- Keep production code independent of `tests/`; test support may import production modules, never the reverse.
- Preserve observable behavior and assertions during file moves. A directory cleanup is not permission to rewrite test semantics.

## Directory responsibilities

Use these directories when the repository has enough tests to justify the separation:

- `tests/unit/`: deterministic tests for pure parsing, normalization, formatting, and value transformations. These should not need a real Git repository, external process, or network.
- `tests/integration/`: tests that verify cooperation with the filesystem, subprocesses, temporary Git repositories, the Git index, or working-tree state.
- `tests/e2e/`: explicit end-to-end entry points that exercise installed tooling and real user-facing workflows, such as installing `simple-git-hooks` and invoking an actual `git commit`.
- `tests/support/`: test-only fixtures, factories, and helpers shared by unit, integration, or E2E tests.

Do not create an empty directory just to match this template. If a category is too small to benefit from its own directory, keep it consolidated and record the reason in the plan.

## Bun discovery and E2E boundary

- Bun's normal test discovery should run test files, not expensive installation workflows.
- Name discoverable tests with Bun's supported test suffixes (for example, `.test.ts`).
- Keep an explicit E2E runner named without a test-discovery suffix (for example, `tests/e2e/gitHook.ts`).
- Expose expensive E2E through an explicit package script, currently `test:hook-e2e`.
- Do not run nested `bun install`, temporary clones, or real Git Hook installation from `prepare`, ordinary `bun install`, the default local commit path, or an automatically discovered unit test.
- Verify Bun's actual test discovery after moving files; do not rely on naming assumptions alone.

## Repository-specific migration guidance

The planned target layout is:

```text
tests/
├── unit/
│   ├── releaseTime.test.ts
│   └── normalizeBaselineWorkflow.test.ts
├── integration/
│   └── releaseTime.test.ts
├── e2e/
│   └── gitHook.ts
└── support/
    ├── normalizeBaselineWorkflow.ts
    └── gitRepository.ts
```

This is a starting point, not a mandatory file list. Before migration:

1. Inspect every `describe` / `it` in the current test files.
2. Classify each case by its real dependencies:
   - Pure input/output logic → unit.
   - Temporary repository, Git commands, Index, working tree, or filesystem lifecycle → integration.
   - Real dependency installation, installed Hook execution, and actual `git commit` → E2E.
3. Identify shared fixtures and helpers. Put them in `tests/support/` only when they are genuinely shared or need a stable home.
4. Keep the E2E helper's unit tests discoverable as normal tests; do not make the E2E runner itself auto-discoverable.
5. Move tests without dropping assertions, reducing scenario coverage, or weakening cleanup and failure checks.

Current files to account for:

- `tests/releaseTime.test.ts` currently mixes pure schedule / badge logic with Git and filesystem integration scenarios. Split by scenario boundary, not by blindly moving the entire file.
- `tests/testGitHookE2EUtils.test.ts` tests the E2E workflow-normalization helper and belongs with normal unit tests.
- `scripts/testGitHookE2E.ts` is an explicit E2E runner and should move under `tests/e2e/`.
- `scripts/testGitHookE2EUtils.ts` is test-only support and should move under `tests/support/` (or a narrower E2E support subdirectory if that is clearer).

## Package scripts and CI

When moving the E2E runner:

- Update `package.json#scripts.test:hook-e2e` to the new explicit runner path.
- Update `.github/workflows/pull_request_check.yml` path matching so changes to the E2E runner **and every helper that affects its behavior** trigger the E2E job.
- Keep ordinary documentation changes outside the E2E trigger set.
- Keep the PR workflow itself active for every PR; do not add a workflow-level `paths` filter that can leave required checks Pending.
- Keep `test:hook-e2e` out of `bun test`, `prepare`, install lifecycle scripts, and ordinary local commits.

## Required validation for a reorganization

Before moving files:

- Record the current test discovery count and passing baseline using the current main branch.
- Record which tests are unit, integration, and E2E; do not use historical CI numbers as the new baseline.

After moving files:

- Run `bun test` and compare discovered test cases with the baseline.
- Run `bun run test:hook-e2e` explicitly and verify real install, Hook installation, successful synchronization commit, and conflict rejection.
- Run `bun run check`, `bun fmt --check`, and `bun lint`.
- Inspect the full diff for missing tests, changed assertions, incorrect imports, and production dependencies on `tests/`.
- Verify E2E path filters with both positive cases (runner and support changes) and negative cases (ordinary docs).
- Mark only commands and checks that actually ran as complete.

Stop and revise the plan if test discovery changes unexpectedly, assertions disappear, E2E can run during ordinary test/install/commit workflows, or CI path filtering can skip a required E2E run.

## Upstream references

Use these as guidance, not as a substitute for inspecting this repository:

- [Superpowers: Test-Driven Development](https://github.com/obra/superpowers/tree/main/skills/test-driven-development)
- [Superpowers: Writing Good Tests](https://github.com/obra/superpowers/blob/main/skills/test-driven-development/writing-good-tests.md)
- [Superpowers: Writing Plans](https://github.com/obra/superpowers/tree/main/skills/writing-plans)
- [Bun test runner documentation](https://bun.sh/docs/test)
