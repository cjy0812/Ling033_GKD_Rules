---
name: github-actions-release-schedule
description: Maintain the release schedule shared by package.json and the GitHub Actions release workflow. Use when changing gkdRelease, workflow on.schedule, the pre-commit synchronizer, or read-only CI validation.
---

# Release Schedule Synchronization

## Source files

- `package.json#gkdRelease.schedule` and `package.json#gkdRelease.timezone`
- The configured release workflow's `on.schedule[0].cron` and `timezone`
- Default workflow: `.github/workflows/build_release.yml`

Both files remain editable. The local Git Hook keeps their effective values aligned before a commit.

## Local Git Hook

The repository uses the existing `simple-git-hooks`; do not add another hook manager.

The `pre-commit` command runs:

1. `bun ./scripts/releaseTime.ts --sync-staged` (also refreshes README Schedule badges when the effective schedule changes)
2. Existing staged lint auto-fix.
3. Existing staged formatter.

The synchronizer compares `HEAD` with the Git index, not the working tree:

- JSON schedule/timezone changed, workflow values unchanged: update the workflow from staged JSON.
- Workflow Cron/timezone changed, JSON values unchanged: update staged JSON from the workflow.
- Both changed: accept only matching effective Cron and timezone values; otherwise fail without overwriting either side.
- Neither changed: skip synchronization. Changes to unrelated package fields or unrelated files must not trigger a rewrite.\n- When the effective schedule changes, refresh only the release-time and timezone badges in the root `README.md`; do not run the full README generator because it reads `dist/README.md`.\n- Read the package configuration from the Git index after synchronization, not from a possibly modified worktree file. If the badges need changing but README has unstaged edits, fail closed; stage only the generated README update.
- Compare normalized Cron values so whitespace and leading-zero differences do not create false conflicts.
- Before writing a target, use `git diff --quiet -- <path>` to detect unstaged edits. This lets Git honor `core.autocrlf` and `.gitattributes`; do not compare raw worktree bytes with index blobs. If the target has unstaged edits, stop and ask the developer to stage or resolve them first.
- After writing, stage only the generated counterpart file. Never use `git add -A` in this hook.
- Regression tests include a CRLF worktree fixture to guard Windows checkout behavior, plus JSON-only/Workflow-only badge refresh and unstaged README protection.

Changing `gkdRelease.workflowPath` is a separate manual migration; the hook refuses to guess which workflow should be moved.

## Read-only checks

- `bun ./scripts/releaseTime.ts --check` validates JSON/YAML consistency without writing.
- `bun run check` includes the read-only schedule check and regression tests.
- `check_fix_push.yml` is the push-side auto-fix workflow: it runs `bun run check`, `bun fmt`, and `bun run lint:fix`; if files changed, it commits and pushes the fixes. It must not synchronize Release Schedule or regenerate README badges. After auto-fixes, it reruns `bun run check`, `bun fmt --check`, and `bun lint` before creating the fix commit.
- Keep the bot-commit guard so an auto-fix commit does not start another auto-fix cycle.
- `check_fix_push.yml` needs `contents: write` for its existing branch commit/push behavior.
- `pull_request_check.yml` remains read-only: it validates the submitted tree and must not synchronize, auto-fix, commit, or push.
- Both workflows use `bun run check` for the read-only Release Schedule consistency check. Do not temporarily synchronize one side and then stash the result.

Hooks are a local convenience and can be bypassed. CI remains the final consistency gate.

## Safety and maintenance

- Keep the release workflow's actual release/build/publish steps unchanged when modifying schedule synchronization.
- Reject invalid Cron expressions and invalid IANA timezones.
- Preserve unrelated YAML content when updating the schedule.
- Do not treat a successful Hook invocation as proof that CI passed; inspect runs for the exact commit SHA.
- Keep the dependency set minimal. `yaml` is a direct `devDependency` because `releaseTime.ts` imports it directly; do not rely on a transitive dependency or add another YAML parser.

## Upstream guidance

- `git-hooks-automation` skill: https://github.com/sickn33/agentic-awesome-skills/tree/main/skills/git-hooks-automation
- GitHub Actions documentation: https://docs.github.com/en/actions

This project skill records the repository-specific rules; consult upstream guidance for general Git Hook patterns.
