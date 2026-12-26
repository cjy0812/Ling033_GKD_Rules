---
name: github-actions-release-schedule
description: Maintain GitHub Actions workflows that synchronize configuration across package manifests and YAML schedules. Use when editing CI automation, workflow schedules, bidirectional config sync, GitHub Actions permissions, or push-triggered auto-fix workflows.
---

# GitHub Actions Release Schedule

## Workflow for changes

1. Inspect the current PR head, changed files, workflow runs, permissions, and existing automation before editing.
2. Determine the source of a configuration change from the Git diff, not from whichever file happens to look newer.
3. If only the package configuration changed, generate the workflow schedule from it.
4. If only the workflow schedule changed, parse it back into the package configuration.
5. If both sides changed, accept only identical effective values; otherwise fail without overwriting either side.
6. Validate the synchronized workspace before committing generated changes.
7. For PR checks, synchronize only in the ephemeral runner workspace and never push.
8. For push automation, grant write permission only to the job that needs it, serialize writes per branch, and verify before pushing.
9. Preserve unrelated YAML content. Re-read the source before writing and abort if it changed during synchronization.
10. Inspect the resulting commit and the actual check runs for that exact SHA. Do not infer success from an earlier run.

## Security and reliability principles

- Prefer least-privilege workflow permissions. Read-only PR validation should use `contents: read`; write access belongs only in the automation that commits generated files.
- Avoid concurrent jobs pushing to the same branch.
- Remember that a push made with `GITHUB_TOKEN` does not trigger another ordinary push workflow. Run the relevant checks before pushing generated changes.
- Keep existing release behavior untouched when the task is only about schedule configuration.
- Use immutable action SHAs when the repository's dependency-update policy supports them; do not broaden a focused fix into unrelated action-version churn.
- Validate YAML syntax, Git diff behavior, and failure paths, not just the happy path.

## Upstream references

- GitHub's `GitHub Actions Expert` agent in `github/awesome-copilot` (least privilege, concurrency, action supply-chain security): https://github.com/github/awesome-copilot/blob/72b50b3a8e3730d0d4f715cb8202740894414f74/agents/github-actions-expert.agent.md
- GitHub Actions documentation: https://docs.github.com/en/actions
- Skill authoring reference: https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md

This project note is a concise, task-specific summary; it does not copy or replace the upstream materials.
