## 真实 Git Hook E2E 补强计划（PR #33，2026-12-28）

### 1. 目标与边界

- [x] 已实现隔离临时仓库链路：Bundle 当前提交、克隆、执行真实 `bun install --frozen-lockfile`，由 `prepare` 安装 `simple-git-hooks`，再执行真实 `git commit` 并检查最终提交树。
- [x] E2E 仅通过显式 `bun run test:hook-e2e` 启动，不加入 `prepare`、`bun install`、默认 `check` 或普通本地 `git commit`。
- [x] 保留现有 `tests/releaseTime.test.ts` 函数级回归测试，不重复同步算法测试。
- [x] 未新增测试框架、Hook 管理器或第三方依赖；未改发布 Workflow；PR 未合并，历史未改写。

### 2. 实施文件

- `scripts/testGitHookE2E.ts`：新增 Bun 脚本，创建临时克隆并执行真实安装和提交。
- `package.json`：增加显式 `test:hook-e2e` 命令，不加入默认 `check` / `test`，避免日常本地测试产生额外安装。
- `.github/workflows/pull_request_check.yml`：增加基于 PR 三点差异的文件筛选步骤；相关 Hook 安装配置、依赖锁定、同步脚本、E2E 脚本或检查 Workflow 变化时运行 E2E。
- `.claude/skills/github-actions-release-schedule/SKILL.md`：记录 E2E 的职责、触发范围及本地/CI 边界。
- `.claude/plan.md`：记录本计划与验证证据。

### 3. E2E 场景

- [x] 已实现正向场景：仅修改并暂存 `package.json#gkdRelease.schedule`，执行真实 `git commit`；断言 Workflow 与 README 徽章进入提交树。
- [x] 已实现负向场景：制造 JSON / Workflow 配置冲突，执行真实 `git commit`；断言 Hook 返回指定冲突错误且 HEAD 不前进。
- [x] 使用 `finally` 清理临时目录；负向提交必须匹配预期冲突错误，其他失败不会被当作预期结果。

### 4. CI 触发策略

- [x] PR Workflow 始终运行现有检查，不使用 Workflow 级 `paths` 过滤，避免必需检查因跳过而长期 Pending。
- [x] 使用 `git diff --name-only base...head` 筛选 `package.json`、`bun.lock`、同步脚本、E2E 脚本、PR 检查 Workflow 与 Push 自动修复 Workflow。
- [x] 只有命中 Hook 集成面才运行 E2E；规则订阅文件、README/模板及普通文档变更不触发。
- [x] 筛选命令使用 `set -euo pipefail`；base/head 无效或差异命令失败时 Job 失败，不静默跳过。

### 当前验证记录（2026-12-28）

- [x] E2E 正向与负向场景在 PR Workflow run [52168727263](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52168727263) 中通过：临时克隆安装、Hook 安装检查、真实提交同步 JSON/Workflow/README、冲突提交被拒绝且 HEAD 不前进。
- [x] 同一运行中的 `bun run check` 通过：TypeScript 检查成功，29 项回归测试、75 次断言通过。
- [x] 首轮 `bun fmt --check` 检出 E2E 脚本格式问题；Push Workflow 自动格式化并推送提交 [dbd70ef](https://github.com/cjy0812/Ling033_GKD_Rules/commit/dbd70effa631c54faa6c2b9ac606f58c40db1985)，变更仅为格式调整。
- [x] 在格式化后的代码提交 `e1377b0` 上重新完成 PR Workflow：E2E、项目检查、格式、Lint、工作区状态全部通过（[run 52168858480](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52168858480)）。

### 最终验证结果（2026-12-28）

- [x] 最终 PR Workflow：**通过**，提交 `e1377b011a130f5596d158350e105183a3ecfbdc`，run [52168858480](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52168858480)。真实 Git Hook E2E、`bun run check`、`bun fmt --check`、`bun lint`、工作区检查全部成功。
- [x] Push Workflow：**通过**，run [52168852684](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52168852684)。自动修复后复检成功；Push 步骤 skipped（没有需要推送的自动修复），不计作实际推送。
- [x] E2E 覆盖真实 `bun install --frozen-lockfile` / `prepare` 安装 Hook、真实 `git commit` 的 JSON → Workflow / README 同步，以及冲突时拒绝提交且 HEAD 不前进。
- [x] 自动格式化提交 `dbd70effa631c54faa6c2b9ac606f58c40db1985` 仅调整 `scripts/testGitHookE2E.ts` 排版；最终 PR CI 已在格式化后的提交上重新通过。

### 5. 验证与风险

- [x] PR CI 运行 E2E，确认安装阶段生成 Hook 文件、真实提交确实触发 Hook（run 52168858480）。
- [x] `bun run check`、`bun fmt --check`、`bun lint` 均在最终 PR CI run 52168858480 通过；29 项回归测试、75 次断言通过。
- [x] Hook 相关文件变更已实际触发 E2E；筛选规则仅匹配指定集成文件，无关规则/文档路径不匹配；PR Workflow 未使用 Workflow 级 paths 过滤。
- [x] 审查本轮提交 diff：仅涉及计划、项目 Skill、PR 检查 Workflow、package.json 脚本和新增 E2E 脚本；自动格式化提交只调整 E2E 脚本格式。无发布流程改动、无临时产物。
- [x] CI 结果按提交 SHA 与实际运行状态记录；Push Workflow 的无改动 Push 步骤标记为 skipped，不表述为真实推送。

### 6. 交付

- [x] 变更已追加到现有 `docs/Template-fix` 分支；ChatGPT 创建的提交均包含 `Co-authored-by: ChatGPT <noreply@openai.com>`。
- [x] 推送前核对分支 HEAD，并以 expected SHA 进行非强制 fast-forward 更新；未覆盖他人提交。
- [x] 推送后复核 PR #33 文件清单、最新提交及 PR/Push Workflow 结果。
- [x] PR 保持 Open；未发布 Review 评论、未合并、未改写历史。

# Release Schedule 同步与检查计划

## PR #33 遗留 Review 修复（2026-12-28）

### B1：Cron 支持范围文档

- [x] 在维护者说明中明确 Cron 固定为五个字段。
- [x] 说明每个字段只接受单个十进制数字或 `*`，并列出各字段取值范围。
- [x] 明确拒绝范围、列表、步长表达式，例如 `1-5`、`1,3,5`、`*/5`。
- [x] 说明扩展支持前必须同步扩展 JSON 配置模型、解析校验及双向转换。
- [x] 保持 Template.md 与 README.md 对应维护者说明一致，并核对对应段落一致。

### B2：Schedule 变更后刷新 README 徽章

- [x] 让暂存区同步函数明确返回是否发生有效 Schedule 变更。
- [x] 仅在 Schedule 实际变化后调用独立徽章刷新逻辑。
- [x] 只更新 README 发布时间与时区徽章，不调用依赖 dist/README.md 的完整生成器。
- [x] README 有未暂存修改时拒绝覆盖；徽章无变化时不写入、不暂存。
- [x] JSON-only、Workflow-only、无关提交及 README 未暂存修改均有回归测试；既有双边一致测试保持通过。
- [x] Schedule-only 测试验证徽章内容与暂存区 package.json 配置一致，且测试夹具不创建 dist 产物。

### 验证与 GitHub 交付

- [x] 先补测试并确认 RED：PR Workflow 在缺少 `renderReleaseBadges` 时失败，证明测试命中缺失能力。
- [x] 实现 GREEN：29 项测试、67 次断言通过。
- [x] Push Workflow 完成自动格式化、项目检查、格式检查、Lint，并成功推送自动格式化提交 `3474cfdb`。
- [x] 检查完整 diff：本轮仅修改计划、Skill、Template/README、同步脚本与测试；未修改发布 Workflow。
- [x] 更新 PR 描述，纠正 B1/B2 当前状态与历史记录冲突。
- [x] 分别回复 B1/B2 Review Thread；在最终 PR Workflow 验证通过后 Resolve。
- [x] 最终 Push Workflow 在 SHA `692e05b56c462d9e702558a6b56109cfe4aed26b` 上通过：[52167426428](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52167426428)。29 项测试、67 次断言、格式与 Lint 检查均通过；自动修复无改动，Push 步骤 skipped。
- [x] 最终 PR Workflow 在同一 SHA 上通过：[52167433937](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52167433937)。TypeScript、订阅检查、29 项回归测试、格式、Lint 与工作区检查全部成功。
- [x] B1/B2 Review Thread 已分别回复，并在最终 PR Workflow 通过后 Resolve。
- [x] PR 保持 Open，不合并、不改写历史。

## 本轮调整：将自动同步迁移到 Git Hook（2026-12-26）

### Git Hook 与暂存区行为

- [x] 保留现有 `simple-git-hooks`，不新增 Hook 管理器；YAML 解析使用已声明并锁定的直接开发依赖 `yaml`。
- [x] `pre-commit` 比较 `HEAD` 与暂存区中的 `package.json#gkdRelease.schedule/timezone` 和目标 Workflow 的 `on.schedule`。
- [x] 只有目标配置值实际变化才同步；修改 package.json 其他字段、README 或其他 YAML/JSON 文件时跳过。
- [x] 仅 JSON 配置变化时，从暂存区 JSON 更新 Workflow；仅 Workflow schedule 变化时，更新暂存区 package.json。
- [x] 两边同时变化时，只接受 Cron 与 timezone 的有效值一致；冲突、非法值或无法解析时阻止 Commit。
- [x] 同步前确认目标文件工作区内容与暂存区一致，避免覆盖未暂存编辑；同步后只 `git add` 被生成的目标文件。
- [x] 保留现有 `pre-push` 检查；`--check` 继续只读，不承担同步。

### GitHub Actions

- [x] `check_fix_push.yml` 保留原有自动格式化、Lint 修复、自动 Commit 和 Push；仅移除 Release Schedule 同步，权限恢复为 `contents: write`。
- [x] 自动 Commit 前重新执行 `bun run check`、`bun fmt --check` 和 `bun lint`，确保推送的是经过复检的最终工作区。
- [x] PR Workflow 移除临时同步、README 刷新及 stash 清理，直接检查 PR 提交树中的配置一致性。
- [x] Push Workflow 与 PR Workflow 均通过 `bun run check` 中的 Release Schedule 只读检查验证提交内容；PR Workflow 仍保持只读。
- [x] 不改动 `build_release.yml` 的 Schedule 或发布步骤。

### 测试、Skill 与文档

- [x] 将暂存区同步回归测试集中放在 `tests/releaseTime.test.ts`：覆盖 JSON-only、YAML-only、两边一致、两边冲突、无关字段、无关文件、目标文件有未暂存修改，以及 CRLF 工作区行尾。
- [x] 更新项目 Skill，记录 Hook 的职责、暂存区边界、冲突策略和 CI 只读职责。
- [ ] 更新本计划中的实施与验证状态；不把未运行的本地测试或 CI 标记为完成。

### 验收

- [x] 运行 Release Schedule 回归测试及项目完整检查：17 项测试、30 次断言通过。
- [x] 运行格式检查与 Lint。
- [x] 检查最终 diff，确认本轮仅改动计划、Skill、Hook 脚本/测试、package.json 与两个检查 Workflow；未改发布 Workflow 的发布步骤。
- [x] Push / PR Workflow 均通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51925719084>、<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51925725610>，验证代码 SHA：`850f2fc7d58bbef6e63a10ede2a2ac5b6739ae12`。
- [ ] PR #33 保持 Open，不合并，不改写历史。

---

## 最新 Review 补强（2026-12-27）

### 依赖声明与文档一致性

- [x] 保留 `yaml` 直接 `devDependency`：实现直接导入 YAML 解析器，不能依赖传递依赖碰巧存在。
- [x] 核对 `bun.lock`：根 workspace 已声明 `yaml: ^2.9.1`，packages 区已锁定 `yaml@2.9.1`；本轮不需要改锁文件。
- [x] 修正文档：明确 `yaml` 是唯一用于本功能的直接解析依赖；不新增其他包或 Hook 管理器。

### 测试补强

- [x] YAML → JSON 方向增加未暂存 `package.json` 保护测试，并验证 index 与工作区内容均未被覆盖。
- [x] CRLF 测试增加同步后 Cron 值和暂存文件断言；统一行尾转换，避免重复插入回车符。
- [x] 通过 `checkSchedule` 覆盖非法 YAML、缺少 schedule、空 schedule、多 schedule 项、非 Map 项及非字符串 Cron。
- [x] 用表驱动用例覆盖 Cron 五字段的最小值、最大值及相邻越界值。
- [x] Push Workflow run [52037291096](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52037291096) 在 `9dd6099` 上通过：`bun run check` 的 24 项测试、57 次断言通过；自动格式化后的 `bun run check`、`bun fmt --check`、`bun lint` 全部通过，并实际生成、推送自动修复提交 `880ad04`。

### 审查范围

- [x] 本轮不改生产同步逻辑，不增加测试框架或其他第三方依赖；`yaml` 已作为直接开发依赖并锁定。
- [x] PR Workflow run [52037411728](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52037411728) 在 `ffa393a` 上通过：TypeScript、订阅检查、24 项回归测试、格式、Lint 和工作区检查全部成功。
- [x] 修复并解决 A2（依赖文档一致性）与 A3（反向未暂存保护）两个对应 Review Thread；T1/T2/T3 测试建议也已补齐。

---

## 本次 Review 回归修复（2026-12-26）

### CI 职责恢复

- [x] 使用独立 Revert Commit 撤销回归来源 `18fb766`，不改写既有历史。
- [x] 恢复原有自动格式化、Lint 修复、自动 Commit 和 Push。
- [x] 从 Push Workflow 移除 Release Schedule 同步；同步职责仅由本地 pre-commit Hook 承担。
- [x] PR Workflow 继续只读检查，不提交或推送。

### 测试目录

- [x] 将 `scripts/releaseTime.test.ts` 移至 `tests/releaseTime.test.ts`，并更新脚本导入路径。

### 本轮验证

- [x] Push Workflow（运行于 `89f9a1e`）通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51932129943>；自动修复后的 `bun run check`、`bun fmt --check`、`bun lint` 均成功，且自动修复 Commit `d21b291` 已成功 Push。
- [x] PR Workflow 在最终自动修复后代码 SHA `c48f056` 上通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51932262554>；TypeScript、订阅检查、17 项回归测试、格式、Lint 与工作区检查均成功。
- [x] Push Workflow 在 `c48f056` 上通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51932257423>；本次 Push 步骤为 skipped，因为没有新的自动修复改动，不将其记作实际推送。
- [x] 自动修复 Workflow 在 `89f9a1e` 上执行 Commit/Push 并成功：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51932129943>；实际生成并推送 `d21b291`，之后对最终工作区执行的项目检查、格式检查和 Lint 均通过。
- [x] PR Workflow 曾在自动修复提交前的 `89f9a1e` 上因格式检查失败：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51932133783>；已在自动修复后代码 SHA `c48f056` 上重新运行并通过。
- [x] 区分真实 Push 与 skipped：仅将 `89f9a1e` 对应运行标记为实际 Commit/Push 成功。

---

## 历史方案与 Review 记录

以下内容记录本轮 Hook 迁移前的实现与 Review 结果。原先由 GitHub Actions 执行双向同步的设计已被本轮计划替代，不再作为最终架构。

# Release Schedule 双向同步计划

## 已确认的行为

- [x] 保留 `package.json#gkdRelease` 与 Workflow 两个编辑入口。
- [x] 本次只改 `package.json` 时，由 JSON 同步到 Workflow。
- [x] 本次只改配置的 Workflow 时，由 YAML 反向同步到 JSON。
- [x] 两边都改时先检查一致性；不一致立即报错，不自动覆盖任何一边。
- [x] 两边都未改时只做只读一致性检查。
- [x] 只管理 `on.schedule` 的 Cron 与 timezone，不重写其他 Workflow 配置。

## 原实施 Checklist

### 脚本与数据一致性

- [x] 复用 `scripts/releaseTime.ts`，新增基于 Git 变更方向的同步入口。
- [x] YAML 反向解析仅接受当前 JSON 配置模型支持的五段数字 Cron 与通配符。
- [x] 校验 timezone 与 Cron 字段范围，非法配置直接失败。
- [x] 写入前复核源文件快照，发现并发编辑则拒绝覆盖。
- [x] 保留 `--check` 只读检查和 `release:sync` 的 JSON → YAML 默认行为。

### GitHub Actions

- [x] 在现有 `check_fix_push.yml` 中先同步、再检查、最后提交并推送。
- [x] 使用 `concurrency.queue: max`，同一分支最多排队 100 个 pending run，不再以新事件替换旧 pending run。
- [x] PR Workflow 在临时工作区同步，不向 PR 分支写入。
- [x] PR 检查明确使用 `contents: read`。
- [x] 自动修复后重新运行检查、格式验证和 Lint，通过后才允许提交。
- [x] 保持原有发布 Workflow 的发布逻辑不变。

### 文档与 Skill

- [x] 修正模板中 Release Schedule 的编辑说明，明确 JSON 与 YAML 两个入口及冲突规则。
- [x] 根据更新后的模板与 dist 统计重新生成根目录 README.md。
- [x] README 发布时间与 timezone 徽章值使用 `encodeURIComponent`，并将 Shields 消息中的连字符转义为双连字符。
- [x] 保存 GitHub Actions 实践摘要与上游来源，供后续 Agent 复用。

### 验证与交付

- [x] `bun install --frozen-lockfile` 成功（见最终 push Workflow）。
- [x] `bun run check` 成功，包含 17 项 Bun 原生回归测试。
- [x] `bun fmt --check` 与 `bun lint` 在自动修复后通过。
- [x] 自动修复结果已提交并推送：[`282e323`](https://github.com/cjy0812/Ling033_GKD_Rules/commit/282e323a38896c4144cef4504bd32f76e7f04633)。
- [x] 最终 push Workflow 全部步骤通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51913702184>。
- [x] 最终 PR Workflow 全部步骤通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51913707379>。
- [x] JSON-only、YAML-only、双边一致/冲突、已有漂移场景均有自动化测试。
- [x] 非法 Cron、非法 timezone、并发编辑保护均有自动化测试。
- [x] 首次多 Commit push、基准缺失、force-push、PR merge-base 场景均有自动化测试。
- [ ] JSON-only 变更触发 Workflow 文件更新的真实远端推送验证（见 A1，尚未验证）。

## PR Review 修复结果（2026-12-26）

### P1：同步正确性与可靠性

- [ ] **A1**：尚未在隔离分支真实验证 Actions 凭据能否推送 `.github/workflows/build_release.yml`；不以普通文件 push 成功代替 Workflow 文件 push 证据。
- [x] **A2**：普通 push 使用完整 before..head 范围；首次分支 push 检查事件中的完整 commits 列表，并合并 event.after 之后排队期间新增的提交；通过 Git 祖先关系判断最后一次配置修改，基准缺失、force-push 历史不连续或提交无法排序时 fail closed。
- [x] **A3（实现）**：使用 `queue: max`；任务从远端最新 HEAD 开始，检查/推送期间若分支前进则重新同步并验证，最多重试五次；只允许普通 fast-forward push。
- [ ] **A3（实测）**：尚未执行至少三次快速连续 push 的真实远端压力演练。
- [x] **A4**：从同一份 package.json 原始快照读取配置，并以该快照作为写入前校验基线。
- [x] **A7**：新增 `tests/releaseTime.test.ts`，17 项回归测试、30 次断言全部通过。

### P2：边界行为与文档生成

- [x] **A5**：比较前规范化 Cron，兼容前导零和多余空格；不支持的范围、列表、步长表达式明确拒绝。
- [x] **A6**：PR 变更范围以 merge-base(base, head)..head 计算；push 使用 push 事件语义。
- [x] **B2**：同步后单独刷新根 README 徽章，不触发完整订阅构建，不改动 dist 产物。

### P3：展示与状态准确性

- [x] **B3**：发布时间与 timezone 徽章值使用 `encodeURIComponent`；Shields 消息中的连字符再转义为双连字符，覆盖 `America/Port-au-Prince`。
- [x] **B4**：修正无证据的推送成功状态；当前状态均按实际 Workflow 运行和提交记录标注。

### 历史状态（2026-12-26；已由后续完成记录取代）

- [x] **B1**：该项曾于 2026-12-26 暂缓；已于 2026-12-27 更新 `Template.md` 与 `README.md`，明确五字段 Cron 的数字 / 通配符范围及不支持的范围、列表和步长表达式。此处仅保留历史决策，不再表示当前待办。

### 其他 Review 意见

- [x] Codex：`bun.lock` 已包含 `yaml@2.9.1`，且 `bun install --frozen-lockfile` 在最终 CI 通过，无需重复改锁文件。
- [x] Codex：README 与 Cron 时间从 `gkdRelease.schedule` 动态读取，不再硬编码 04:00。

## 范围约束

- 不新增独立 Workflow。
- 不改变 `build_release.yml` 的发布步骤。
- 不新增除已声明的 `yaml` 直接开发依赖外的第三方依赖；`yaml@2.9.1` 已锁定在 `bun.lock`。
- 不改写既有 PR 历史；新增 Commit 采用正常追加方式。
- 不合并 PR；CI 结果与代码交付分开报告。

---

## Review 6518591189 修复跟踪（2026-12-27）

### P2：YAML 异常输入测试

- [x] 六组 YAML fixture 使用真实换行，不再传入字面量反斜杠与 `n`。
- [x] 非法 YAML 用例通过 `parseDocument().errors` 确认输入本身语法无效。
- [x] 缺少/空/多项 schedule、非 Mapping 项、非字符串 Cron 分别断言预期错误。
- [x] 由 Push Workflow 执行的 `bun run check`、格式与 Lint 检查通过；自动格式化提交已推送。
- [x] PR Workflow 在最终验证提交 `dd61e7073e7cfd5a5f1b180403d4ddb6224ce032` 上通过：[52054016054](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52054016054)。

### P2：文档与生成产物

- [x] `Template.md` 改为描述本地 `pre-commit` Hook 根据暂存区变更方向双向同步。
- [x] 明确 GitHub 网页编辑不会触发本地 Hook，CI 只执行只读一致性检查。
- [x] 同步更新 `README.md` 对应说明。
- [x] 核对 `Template.md` 与 `README.md` 的发布时间说明，替换后的段落逐字一致。

### 范围边界

- [x] 不修改 Release Schedule 生产同步逻辑。
- [x] 不处理真实 Git Hook 端到端演练；该项留待单独讨论。
- [x] 分别回复两个 P2 Review Thread，并在验证完成后 Resolve；两个 Thread 均已确认进入 Resolved 状态。

---

## PR #33 本轮 Review 修复计划（2026-12-28）

### 目标与范围

- [x] 删除 Push Workflow 自动修复前的重复 `bun run check`；保留自动修复后的完整质量门禁。
- [x] 为 README 生成与 Schedule 徽章增量刷新补充设计意图注释，删除只复述代码动作的注释；明确完整生成依赖 `Template.md`、`dist/README.md`，Hook 增量刷新只改两个徽章，避免无关构建。
- [x] 新增 `release:check` package script，并由聚合 `check` 调用；保留 `release:sync` 的 JSON → Workflow 同步职责。
- [x] 保留 CI commit 与 push 已有的 `-c core.hooksPath=/dev/null`。依赖安装会运行 `prepare` 安装 simple-git-hooks，但这两条 Git 写操作已显式禁用 Hook；本轮不重复改动。
- [ ] 不处理其他未授权 Review 线程，不发布评论、不 Resolve、不合并、不改写历史。

### 实施顺序

1. [x] 先将本计划写入仓库，再开始代码修改。
2. [x] 修改 package.json、Push Workflow 与 README 生成脚本注释。
3. [x] 检查差异，确认 Template 占位符和完整 README 生成路径未被改变；未修改 Template.md、README.md 或完整生成逻辑。
4. [x] PR Workflow run [52220485846](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52220485846) 通过：真实 Git Hook E2E、`bun run check`（29 项测试 / 75 次断言）、`bun fmt --check`、`bun lint` 与工作区检查全部成功。首轮格式检查仅因本计划 Markdown 空行格式失败；修正后在本次 run 通过。
5. [x] 代码变更提交均追加 `Co-authored-by: ChatGPT <noreply@openai.com>`，正常追加至现有 `docs/Template-fix` 分支；未强制更新。

### 验收记录

- [x] 通过 PR Workflow run 52220485846 验证项目检查、格式、Lint 与真实 Hook E2E；通过 Push Workflow run [52220479513](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52220479513) 验证自动修复后的项目检查、格式与 Lint。
- [x] 推送后复核最新分支提交及 PR/Push Workflow 状态；PR 保持 Open，未合并、未发布评论、未 Resolve Review Thread、未改写历史。

---

## Codex / CodeRabbit 双 AI Review 修复计划（PR #33，2026-12-28）

### 审查基线与执行约束

- [x] 本轮 AI Review 原始审查基线为 `871290f68a4e8d2f8ba26ab2a62ba74f73cc41e8`；本次执行时以最新分支代码复核，代码修复及最终 CI 验证 SHA 为 `6292dc3bd62add0dd445f58dde7e50f72f28c206`。旧 Review 只作为发现来源，不直接当作当前代码事实。
- [x] 仅在现有 `docs/Template-fix` 分支追加提交；每次写入前核对预期 HEAD，通过 GitHub Contents API 正常追加提交，未强推、未改写历史。
- [x] PR #33 保持 Open；未合并、未强推、未改写历史。代码和 CI 验证完成后逐条回复 7 个 inline Review Thread，并为 R6/R7 补充汇总说明；不自动 Resolve Thread。
- [x] 所有功能修复均先增加或更新可复现测试；仅将 GitHub Actions 中实际运行的结果记为通过。
- [x] 本计划先于代码修改独立提交；初始 Plan `516f3b4`，授权补充 Plan-only Commit `8f6fe01`。完成两次 Plan 提交后才开始代码与测试修改。

### 7 项核实结果与验收

#### R1：隔离测试中的 Git 环境变量（CodeRabbit Major）

- [x] 检查 `tests/releaseTime.test.ts` 中临时仓库辅助函数及其调用的同步逻辑。
- [x] 对 fixture 执行隔离，清除仓库定位变量：`GIT_DIR`、`GIT_WORK_TREE`、`GIT_INDEX_FILE`、`GIT_COMMON_DIR`、`GIT_PREFIX`、`GIT_OBJECT_DIRECTORY`、`GIT_ALTERNATE_OBJECT_DIRECTORIES`、`GIT_SHALLOW_FILE`、`GIT_QUARANTINE_PATH`、`GIT_NAMESPACE`、`GIT_CEILING_DIRECTORIES`。
- [x] 只清除仓库定位变量，保留其他 Git 配置；测试结束后恢复调用者进程环境。
- [x] 回归测试注入外部仓库变量，并验证调用者仓库 HEAD、Index tree 与 local config 不变。
- [x] 最终 CI 的 37 项测试全部通过（99 次断言）；真实 Hook E2E 也在隔离环境中通过。

- [ ] 检查 `tests/releaseTime.test.ts` 中临时仓库辅助函数及其调用的同步逻辑。
- [ ] 在 fixture 执行期间清除会把 Git 命令重定向到调用者仓库的仓库定位变量（至少核对 `GIT_DIR`、`GIT_WORK_TREE`、`GIT_INDEX_FILE`、`GIT_COMMON_DIR`、`GIT_PREFIX`）。
- [ ] 保留非仓库级 Git 配置变量；确保正常同仓库 Hook 行为不受影响。
- [ ] 增加回归测试：在模拟外部 Git 环境变量时，fixture 操作不得改变调用者仓库 HEAD、Index 或配置。
- [ ] 若当前测试工具无法安全构造真实调用者仓库，记录验证限制，不宣称完成实测。

#### R2：E2E Schedule 不依赖 PR 当前配置（Codex P2 / CodeRabbit Major）

- [x] 在 disposable clone 中先将完整 Schedule 与 timezone 写入确定性测试基线，允许基线内容已一致时创建空基线提交。
- [x] 正向与冲突场景均使用同一组固定输入；测试 schedule 包含非默认 minute、day-of-month、month、day-of-week，README badge 和 Cron 断言与输入一致。
- [x] 真实 `bun install --frozen-lockfile` 安装 Hook，随后执行真实正向与负向 `git commit`；正向同步完整 Workflow / README，负向冲突拒绝且 HEAD 不前进。
- [x] 最终 PR Workflow run [52224784222](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52224784222) 中 E2E 通过。

- [ ] 在 disposable clone 中将完整 Schedule 与 timezone 初始化为测试专用确定值，而不是只覆盖 hour。
- [ ] 正向与冲突场景的 Cron、README badge 断言均从测试输入推导，或明确使用同一组固定测试值。
- [ ] 增加 minute / calendar field 非默认值回归场景，证明合法 PR 配置不会让 E2E 误失败。
- [ ] 保持真实安装、真实 Git commit、冲突拒绝及 HEAD 不前进断言。

#### R3：README 工作区与 Index 一致性（Codex P2 / CodeRabbit Minor）

- [x] 修正 `syncStagedChangesAndRefresh`：先读取 Index README 并渲染，再判断是否需要写工作区。
- [x] Index 徽章仍旧时，不能因工作区未暂存徽章已手动匹配而提前放行；缺少 Index README 明确报错。
- [x] Index 徽章已匹配时不检查工作区差异，允许保留无关未暂存 README 编辑；需要刷新时仍保护未暂存内容及并发修改。
- [x] 回归测试覆盖“未暂存徽章掩盖旧 Index”和“Index 正确但存在无关未暂存编辑”两种情况；最终 37 项测试通过。

- [ ] 修正 `syncStagedChangesAndRefresh` 的提前返回顺序，先读取并检查 Index README。
- [ ] 若 Index 徽章与 staged Schedule 不一致，不得因工作区 README 已手动改成目标值而提前放行。
- [ ] 对需要更新的 README 保留未暂存编辑保护；不覆盖用户工作区内容。
- [ ] 增加回归测试：工作区徽章匹配新 Schedule、Index README 仍为旧值且未暂存时，Hook 必须阻止不一致提交。

#### R4：从非法 HEAD 配置恢复（CodeRabbit Minor）

- [x] 复核历史 JSON / Workflow 解析失败时的变更判定。
- [x] 历史 HEAD 解析失败只视为基线已变化；从 Index 读取的新 JSON / Workflow 仍严格校验。
- [x] staged JSON、Workflow 仍须严格校验；双方 staged 冲突仍拒绝。
- [x] 分别覆盖非法 HEAD JSON Schedule、timezone、历史 Workflow Cron 和 Workflow 结构的恢复路径；最终 37 项测试通过。

- [ ] 复核历史 JSON / Workflow 解析失败时的变更判定。
- [ ] 允许无效历史值被视为已变化的旧基线，使合法 staged 配置可以作为同步来源。
- [ ] staged JSON、Workflow 仍须严格校验；双方 staged 冲突仍须拒绝。
- [ ] 分别覆盖非法 HEAD timezone、非法 HEAD Cron / Workflow 结构的修复路径；不得放宽最终提交配置校验。

#### R5：拒绝纯 Offset 时区标识（CodeRabbit Minor）

- [x] 明确项目使用命名时区标识，不将 Intl 接受任意 offset 视为符合约定。
- [x] 拒绝 `+01:00` / `-hh:mm` 格式的纯 Offset 输入，同时保留 `Asia/Shanghai`、`Etc/GMT-1` 等命名标识。
- [x] 测试覆盖 package JSON 只读检查、Workflow 暂存配置校验及合法命名时区；最终 37 项测试通过。

- [ ] 明确当前项目允许的 IANA timezone 规则，并确认运行时对命名时区的支持。
- [ ] 拒绝 `+01:00` 等纯 Offset 输入，同时保留 `Asia/Shanghai`、`Etc/GMT-1` 等合法命名标识。
- [ ] 为 package JSON 输入、Workflow timezone 输入及只读检查增加一致的回归测试。
- [ ] 不把“Intl 接受”单独作为满足项目 IANA 标识约定的证据。

#### R6：E2E 文件筛选包含 README Renderer（CodeRabbit Nitpick）

- [x] 在 `.github/workflows/pull_request_check.yml` 的 Hook E2E 文件筛选中增加 `scripts/updateReadMeMd.ts`。
- [x] 当前 PR 改动实际命中 Renderer 集成面，PR Workflow 中 E2E 确实执行并通过；锚定正则同时排除普通 `README.md` / `Template.md` 文档路径。
- [x] PR Workflow 未使用 Workflow 级 paths 过滤，必需检查保持运行。

- [ ] 在 `.github/workflows/pull_request_check.yml` 的 Hook E2E 文件筛选中增加 `scripts/updateReadMeMd.ts`。
- [ ] 验证修改 Renderer 会触发 E2E；普通 README / Template 文档修改仍不会触发。
- [ ] 保持 PR Workflow 不使用 Workflow 级 paths 过滤，避免必需检查被跳过。

#### R7：Plan 中 B1 状态矛盾（CodeRabbit Minor）

- [x] 核对 B1 已完成证据与旧“明确暂缓”条目。
- [x] 将旧暂缓内容标注为 2026-12-26 历史决策，并说明 2026-12-27 已更新 `Template.md` 与 `README.md`；不再作为当前待办。
- [x] 已从两份文件实际内容核对 Cron 语法限制与当前状态一致。

- [ ] 核对 B1 已完成证据与旧“明确暂缓”条目。
- [ ] 删除或改写过期暂缓条目，使当前状态唯一且与 Template.md / README.md 实际内容一致。
- [ ] 保留历史记录时明确标注为历史状态，不与当前状态混淆。

### 实施顺序

1. [x] 初始 Plan `516f3b4` 与授权补充 Plan-only Commit `8f6fe01` 均在代码修改前提交。
2. [x] 复核当前源文件、测试辅助函数、Workflow 和项目脚本；阅读通用 Code Review Skill。
3. [x] 对 R1–R7 按测试先行实施最小修改；每项均有对应回归或 Workflow 断言。
4. [x] GitHub Actions 在 Bun 1.5.0 / Ubuntu 26.04 上验证：PR run [52224784222](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52224784222) 的真实 Git Hook E2E、37 项测试 / 99 次断言、TypeScript、格式、Lint、工作区状态全部通过；Push run [52224778552](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52224778552) 的自动修复后检查、37 项测试 / 99 次断言、格式、Lint 全部通过。Push 步骤 skipped（无自动修复差异），未将其记作实际推送。
5. [x] 检查最终 PR diff、测试副作用和关键实现；恢复 README 生成及 GITHUB_REF_NAME 来源说明注释。
6. [x] 修复提交均正常追加到 `docs/Template-fix`，带 `Co-authored-by: ChatGPT <noreply@openai.com>`；Push Workflow 正常运行，无强推或历史改写。
7. [ ] 核验最终 PR HEAD、文件清单和 CI 后，逐条回复对应 Review 评论；不 Resolve、不合并。

### 当前执行记录

- [x] 依据 Codex 与 CodeRabbit 评论完成初步核实，合并重复意见后形成以上 7 项。
- [x] 阅读 GitHub 上的通用 Code Review Skill（awesome-skills/code-review-skill，固定提交 `4850184`），采用先理解上下文、按风险优先、边界测试与具体验收的审查方法。
- [x] 独立 Plan 提交：`516f3b4`；授权补充：`8f6fe01`。
- [x] R1–R7 代码 / 测试修复已提交并推送；最终代码验证 SHA：`6292dc3bd62add0dd445f58dde7e50f72f28c206`。
- [x] PR CI run 368 和 Push CI run 448 全部通过；PR E2E 明确报告真实安装、真实提交同步和冲突拒绝通过。
- [ ] 对应 Codex / CodeRabbit Review 回复：本计划更新后发布，并核验回复 ID。

## 用户授权执行补充（2026-12-28）

- [x] 用户已明确授权执行上方 R1–R7，要求先记录 Plan，再逐项补测试、最小修改、完整验证、追加 AI 署名提交并推送现有 PR 分支。
- [x] 明确交付边界：PR #33 保持 Open；不合并、不强推、不改写历史；修复与验证完成后逐条回复对应 AI Review 评论，说明已处理并附证据，不擅自 Resolve。
- [x] Plan 独立提交已存在（`516f3b4`）；本补充必须作为另一个 Plan-only Commit 写入，代码修改只能在该提交完成后开始。
- [x] 注释保全审查：已对比 PR 原始代码与当前代码；恢复 `scripts/updateReadMeMd.ts` 中统计正则、模板读取、占位符替换及完整 README 写入说明，并恢复 `.github/workflows/check_fix_push.yml` 中 `GITHUB_REF_NAME` 的来源说明；没有进行无授权的注释清理。
- [x] R1–R7 已由实际 GitHub Actions 验证；本轮曾出现的测试夹具失败均在后续提交中修正，最终只记录 SHA `6292dc3` 上通过的结果。
- [x] 当前 Desktop Commander 设备均离线；未声称完成本地终端执行。全部运行验证来自 GitHub Actions，按实际运行 SHA 与状态记录。


### 最终 CI 与当前交付记录（2026-12-28）

- [x] PR #33 最终代码 SHA：`6292dc3bd62add0dd445f58dde7e50f72f28c206`；PR run #368 [52224784222](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52224784222) 全部通过。
- [x] 最终 PR E2E 输出：`Git Hook E2E passed: isolated install, real commit synchronization, and conflict rejection.`
- [x] 最终回归测试：37 项通过、0 项失败、99 次断言；TypeScript 检查无错误；格式、Lint、工作区检查全部通过。
- [x] Push run #448 [52224778552](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52224778552) 全部质量步骤通过；自动提交 / Push 步骤因无自动修复差异而 skipped。
- [x] PR 保持 Open；未合并、未强推、未改写历史；等待本 Plan 终态提交再次触发检查。
- [ ] Review 回复与回复 ID：待逐条发布并回填。
