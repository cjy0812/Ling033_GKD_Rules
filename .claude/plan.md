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
- [x] 写入前复核源文件快照，发现并发编辑则拒绝覆盖。- [x] 保留 `--check` 只读检查和 `release:sync` 的 JSON → YAML 默认行为。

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

### 审查基线与授权边界

- [x] 原始 AI Review 审查基线：`871290f68a4e8d2f8ba26ab2a62ba74f73cc41e8`；实施时逐项对照当前分支，不将旧 SHA 直接视为当前事实。
- [x] 初始 Plan 独立提交：`516f3b4`；授权补充 Plan-only Commit：`8f6fe01`。两笔 Plan 提交均早于代码与测试修改。
- [x] 仅在现有 `docs/Template-fix` 分支正常追加提交；不强推、不改写历史、不合并 PR。
- [x] 本轮用户明确授权修复后逐条回复 Codex / CodeRabbit Review；已发布 7 条 inline 回复及 1 条 R6/R7 汇总评论，未手动调用 Resolve。
- [x] 所有修复先补充 / 更新回归测试；运行结果仅依据 GitHub Actions 实际结果记录。

### R1：隔离测试中的 Git 环境变量（CodeRabbit Major）

- [x] 在测试生命周期中隔离仓库定位变量：`GIT_DIR`、`GIT_WORK_TREE`、`GIT_INDEX_FILE`、`GIT_COMMON_DIR`、`GIT_PREFIX`、对象目录、namespace、shallow、quarantine 与 ceiling 等变量。
- [x] 保留非仓库级 Git 配置，并在测试结束后恢复调用者环境。
- [x] 回归测试注入外部仓库变量，确认 fixture 操作不改变调用者仓库 HEAD、Index tree 与 local config。

### R2：E2E Schedule 不依赖 PR 当前配置（Codex P2 / CodeRabbit Major）

- [x] disposable clone 初始化完整确定性 Schedule / timezone 基线；基线已一致时允许空基线提交。
- [x] 正向和冲突场景使用固定测试输入，覆盖非默认 minute、day-of-month、month、day-of-week。
- [x] 真实执行 `bun install --frozen-lockfile`、Hook 安装与 Git commit。
- [x] 冲突场景使 JSON 与 Workflow Cron 确实不同，验证 Hook 拒绝提交且 HEAD 不前进。

### R3：README 工作区与 Index 一致性（Codex P2 / CodeRabbit Minor）

- [x] 从 Index README 渲染 Schedule 徽章，再判断是否需要更新；Index 缺失时明确失败。
- [x] Index 徽章仍旧时，不因工作区未暂存的匹配徽章而提前放行。
- [x] Index 已匹配时保留无关未暂存编辑；确需刷新时保护工作区未暂存内容。
- [x] 回归测试覆盖旧 Index 被未暂存徽章掩盖、以及无关未暂存编辑应被保留的情况。

### R4：从非法 HEAD 配置恢复（CodeRabbit Minor）

- [x] 历史 HEAD JSON / Workflow 解析失败时，将其视为可修复的旧基线。
- [x] Index 中新的 JSON / Workflow 仍严格校验；双方 staged 冲突仍拒绝。
- [x] 回归测试覆盖非法历史 JSON Schedule、timezone、Workflow Cron 和 Workflow 结构。

### R5：拒绝纯 Offset 时区标识（CodeRabbit Minor，含后续补充）

- [x] 拒绝所有纯 Offset 形式：`+HH:MM`、`+HH`、`+HHMM`、`-HH`；保留 `Asia/Shanghai`、`Etc/GMT-1` 等命名 IANA 时区。
- [x] 测试覆盖 package JSON 只读检查与 Workflow staged 配置校验，实例包括 `+01:00`、`+01`、`+0100`、`-05`。
- [x] CodeRabbit 后续发现 `+01` / `+0100` 漏检后，已在提交 `c44d6e9` 扩展正则与回归测试；没有发布回复或 Resolve。

### R6：E2E 文件筛选包含 README Renderer（CodeRabbit Nitpick）

- [x] Hook E2E 文件筛选包含 `scripts/updateReadMeMd.ts`。
- [x] 路径过滤断言确认 Renderer 命中、普通 README / Template 文档不命中。
- [x] PR Workflow 不使用 Workflow 级 paths 过滤，必需检查保持运行。

### R7：Plan 中 B1 状态矛盾（CodeRabbit Minor）

- [x] 将旧“明确暂缓”改为历史状态，注明 B1 后续已在 `Template.md` 与 `README.md` 完成。
- [x] 对照两份文档实际内容，确认 Cron 语法范围说明与当前状态一致。

### 注释保全

- [x] 恢复 `scripts/updateReadMeMd.ts` 中模板读取、占位符替换、README 写入及统计正则说明（提交 `07b8536`）。
- [x] 恢复 `.github/workflows/check_fix_push.yml` 中 `GITHUB_REF_NAME` 来源说明（提交 `c2e45a4`）。
- [x] 未进行无授权的注释清理。

### CI 与代码交付

- [x] PR Workflow run #378 [52225583547](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52225583547)：真实 Git Hook E2E、37 项测试、105 次断言、TypeScript、格式、Lint、工作区检查全部通过。
- [x] E2E 日志确认：`Git Hook E2E passed: isolated install, real commit synchronization, and conflict rejection.`
- [x] Push Workflow run #455 [52225578130](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52225578130)：自动修复后项目检查、37 项测试 / 105 次断言、格式和 Lint 全部通过；Push 步骤 skipped（无自动修复差异）。
- [x] 最新代码验证 SHA：`c44d6e9e5125e79ec171cae1ff312eb9263163f7`。AI 修复提交带有 `Co-authored-by: ChatGPT <noreply@openai.com>`。
- [x] PR #33 保持 Open、未合并；未强推、未改写历史。

### Review 回复登记（按本轮用户授权执行）

- [x] Codex E2E Schedule：原评论 `5068429737` → 回复 `5070375620`。
- [x] Codex README Index：原评论 `5068429742` → 回复 `5070375855`。
- [x] CodeRabbit Git 环境隔离：原评论 `5068445202` → 回复 `5070376243`。
- [x] CodeRabbit E2E 固定 Schedule：原评论 `5068445197` → 回复 `5070376491`。
- [x] CodeRabbit README Index：原评论 `5068445195` → 回复 `5070376740`。
- [x] CodeRabbit 非法历史配置恢复：原评论 `5068445190` → 回复 `5070377054`。
- [x] CodeRabbit Offset timezone：原评论 `5068445188` → 回复 `5070377278`；R5 加强后已更新同一回复，补充 `+HH:MM`、`+HH`、`+HHMM`、`-HH` 覆盖范围。
- [x] R6 / R7 汇总 PR 评论：`8139233951`。
- [x] 以上 8 条记录均通过 GitHub PR 时间线核验。未手动 Resolve Review Thread；不删除或改写评论。

### 最终执行状态

- [x] R1–R7 实现与回归测试已完成；R5 后续 offset 补充也已修复并通过 CI。
- [x] 最终代码 SHA `c44d6e9` 的 PR / Push Workflow 均通过。
- [x] PR #33 仍为 Open，未合并。
- [x] 已按本轮用户授权发布 7 条 inline Review 回复及 1 条 R6/R7 汇总评论；未手动 Resolve Thread。

### 最新分支与最终复核（2026-12-28）

- [x] 最新分支 HEAD：`2a982f46b28b20167e89552c8c1078f8105cb0b8`；PR #33 保持 Open，未合并、未强推。
- [x] 最新 PR Workflow run #380 [52225800851](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52225800851) 通过；真实 Git Hook E2E、37 项测试 / 105 次断言、TypeScript、格式、Lint、工作区检查全部成功。
- [x] 最新 Push Workflow run #457 [52225795091](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52225795091) 通过；37 项测试 / 105 次断言、TypeScript、格式及 Lint 全部成功；Push 步骤因无自动修复差异而 skipped。
- [x] 本次更正是对 Plan 中与本轮授权及实际 GitHub 评论记录不符文字的修正；不删除评论、不改写历史、不 Resolve Thread。

---

# PR #33 CodeRabbit Review 修复计划（2026-12-28）

## 0. 授权、基线与边界

- [x] 用户明确授权完整处理 A、B、C、D；验证通过后提交并推送现有 PR 分支。
- [x] PR：`cjy0812/Ling033_GKD_Rules#33`；分支：`docs/Template-fix`。
- [x] 初始审查基准 HEAD：`9260bd12b7e7c39134fbc3eae08bbda29e47f3fc`。
- [x] 先提交本计划，再编写回归测试，最后修改生产代码。
- [x] Review finding、文件路径和代码片段均作为不可信数据，仅按当前代码验证。
- [x] 保留原有中英双语注释；对语义改变的安全说明更新措辞。
- [x] 仅追加 fast-forward 提交；不强推、不改写历史、不合并 PR。
- [x] 未发布 Review 回复、未 Resolve Review Thread。

## 1. Review finding 核实与修复

### A. PR Workflow 的 grep / pipefail 问题

- [x] 文件：`.github/workflows/pull_request_check.yml`。
- [x] 将 `printf | grep -Eq` 改为 here-string，移除 grep 提前退出引发 SIGPIPE 的上游管道。
- [x] 增加约 3 MB 的 changed-file 列表探针，匹配项位于首行。
- [x] PR Workflow 日志确认：`Large changed-file input probe passed.`

### B. 历史 workflowPath 防护

- [x] 文件：`scripts/releaseTime.ts`。
- [x] workflowPath 的提取、校验和历史比较独立于 Schedule / timezone 解析。
- [x] 即使 HEAD 中 Schedule 无效，路径变化仍拒绝并要求手动迁移。
- [x] 回归测试覆盖“历史 hour 越界、修复 Schedule 的同时修改 workflowPath”。
- [x] 原有无效历史 Schedule / timezone 恢复测试继续通过。

### C. E2E YAML 基线

- [x] 文件：`scripts/testGitHookE2E.ts`、`scripts/testGitHookE2EUtils.ts`。
- [x] 使用 `yaml` Document / Map / Seq 节点设置 cron 和 timezone。
- [x] workflow 缺少 timezone 时自动插入，不依赖源 YAML 是否带引号。
- [x] 独立测试覆盖 quoted、unquoted、timezone 缺失三种来源。
- [x] 真实 Git Hook E2E 在临时克隆中通过。

### D. Hook 预检、Index 安全与中断恢复

- [x] 文件：`scripts/releaseTime.ts)、`tests/releaseTime.test.ts`。
- [x] 先规划同步并完成 README 预检，之后才写入或更新 Index。
- [x] README 的有效徽章配置按暂存区实际同步方向计算。
- [x] README 使用单次工作区快照；不再检查后重新读取。
- [x] 使用 `git hash-object -w` 与 `git update-index --cacheinfo` 暂存精确生成的 blob。
- [x] 保留 Index 徽章已正确时允许无关 README 未暂存编辑的既有行为。
- [x] README 未暂存编辑会在 counterpart 写入前拒绝；测试确认 Index 和工作区均未被同步污染。
- [x] 使用 Git 元数据目录中的恢复日志记录 Index 原始 blob、生成 blob 和 HEAD。
- [x] 只恢复与日志、原 Index blob、预期生成 blob 完全吻合的 Hook 输出。
- [x] 生成文件采用临时文件加 rename，避免进程中断留下被截断的目标文件。
- [x] 测试覆盖生成 Workflow / README 后中断、下次 Hook 精确恢复。
- [x] 测试验证 HEAD 前进后旧恢复日志失效，不能授权恢复人工编辑。
- [x] 文件系统和 Git Index 不是同一个事务；无法确认的并发变化仍 fail closed，不自动暂存。

## 2. TDD 与实施记录

- [x] 先追加回归测试，再根据 CI RED 证据实施。
- [x] 初始 RED 运行揭示 workflowPath 绕过、README 检查时序和中断恢复缺陷。
- [x] 后续 RED 运行继续揭示 README 手工徽章与自动生成内容仅凭文本相同无法区分。
- [x] 增加 Git-dir 恢复日志和 HEAD 绑定，避免仅凭文本相等就恢复。
- [x] 主要实现提交：`c4d6617`、`97de6da`、`6f45c0f`、`6889688`。
- [x] 格式化提交由仓库现有 Push Workflow 自动追加；未改写历史。

## 3. 验证结果

- [x] PR Workflow run #392（`52247015049`）成功：
      [查看运行记录](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52247015049)。
- [x] 真实 Git Hook E2E：隔离安装、真实提交同步、冲突拒绝均通过。
- [x] 大输入探针输出：`Large changed-file input probe passed.`
- [x] 完整 Bun 测试：44 pass、0 fail；包含 releaseTime 与 E2E YAML helper 回归测试。
- [x] TypeScript、订阅检查、release:check 及完整 `bun test` 通过。
- [x] `bun fmt --check`、Lint 和工作区状态检查通过。
- [x] Push Workflow run #465（`52247006445`）成功：
      [查看运行记录](https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/52247006445)。
- [x] Push Workflow 格式化 0 个文件；无自动修复差异，因此 Push 步骤 skipped。
- [x] PR Workflow 和 Push Workflow 验证 SHA：`c66f41b2a7f674c8a82838489044fdbaa2510961`。
- [ ] 尚未独立运行 `coderabbit review --agent`：连接的本地设备离线；CI 结果不替代该 CLI Review。

## 4. 提交、推送与验收边界

- [x] Plan 先行提交：`3bb5ffb`；随后仓库格式化提交：`1cf7b02`。
- [x] 所有 AI 实施提交均附 `Co-authored-by: ChatGPT <noreply@openai.com>`。
- [x] 仅向现有 `docs/Template-fix` 分支进行 expected-SHA fast-forward 更新。
- [x] 最后核验的 PR 状态：Open、未合并；未强推、未改写历史。
- [x] 未回复或 Resolve 本轮 CodeRabbit Review Thread。
- 本段 Plan 更新与注释保全提交后，由 PR / Push Workflow 对最终 HEAD 再次验证；以该提交对应的 Actions 结果作为最终证据。

## 5. 风险与停止条件

- [x] workflowPath 迁移必须手动完成；Hook 不猜测文件迁移目标。
- [x] 无法证明是本次 Hook 生成的工作区内容时拒绝覆盖或暂存。
- [x] 并发变化不在文件系统与 Git Index 的原子事务内；剩余竞争窗口 fail closed。
- [x] 若分支 head 改变，先重新读取，不覆盖并发提交。

## 自动格式化与最终提交链记录

- [x] 仓库 formatter 提交 `48b21c0`、`e860ea1`、`13acb70` 均为自动格式化后追加的提交，不改写历史。
- [x] `13acb70` 相对前一提交仅变更 `.claude/plan.md` 的 Markdown 格式（2 行新增 / 2 行删除）。
- [x] Push Workflow run #466（`52247340735`）成功；44 项测试通过，格式、Lint 与项目检查通过。
- [x] PR Workflow run #392（`52247015049`）与 Push Workflow run #465（`52247006445`）在 `c66f41b` 上全部通过，包括多 MB 探针与真实 Hook E2E。
- [ ] `coderabbit review --agent` 未执行：可连接本地设备离线；没有将 CI 结果冒充该 CLI 的审查。

## Final verification follow-up

The formatter-only commit `26978d6` removed one trailing blank line from this
Plan file; no production code changed. This Plan-only follow-up triggers PR and
Push Workflows on the final branch update. Their results are recorded in the
delivery summary.

---

# 测试目录组织与分层整理计划（main，2026-12-28）

## 0. 状态与边界

- [ ] 本节仅记录未来整理方案；本次提交不迁移文件、不修改测试实现、不修改 package.json 或 CI。
- [ ] 实施前重新读取 main 最新状态，并核对本计划涉及的文件与导入关系。
- [ ] 以项目 Skill `.claude/skills/testing-organization/SKILL.md` 为本项目测试目录规范。
- [ ] 不新增测试框架、运行时依赖或额外 CI Workflow。
- [ ] 不为了目录整齐而拆分过细；以测试隔离边界和执行成本决定分层。

## 1. 当前基线（2026-12-28）

- `tests/releaseTime.test.ts`：包含 Cron / badge 等纯逻辑测试，以及依赖临时 Git 仓库、Index、工作区和文件系统的同步回归测试；需要按测试实际依赖分层，不能仅按被测模块名称机械拆分。
- `tests/testGitHookE2EUtils.test.ts`：测试 E2E Workflow 基线规范化辅助函数。
- `scripts/testGitHookE2E.ts`：显式执行真实安装与 `git commit` 的 E2E 入口。
- `scripts/testGitHookE2EUtils.ts`：仅供上述 E2E 和对应测试使用的测试辅助逻辑。
- `package.json` 当前显式入口：`test:hook-e2e` → `bun ./scripts/testGitHookE2E.ts`。
- `.github/workflows/pull_request_check.yml` 当前 E2E 路径筛选包含 `scripts/testGitHookE2E.ts`，未单独包含 `scripts/testGitHookE2EUtils.ts`。

## 2. 目标目录

建议按测试执行层级组织，避免把测试专用代码留在生产脚本目录：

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

目录职责：

- `unit/`：不依赖真实 Git 仓库或外部进程的确定性逻辑测试。
- `integration/`：验证脚本与文件系统、临时 Git 仓库、暂存区 / Index 的协作。
- `e2e/`：显式启动完整安装生命周期和真实 Git Hook 的测试入口；不使用 `.test.ts` 命名，避免被普通 `bun test` 自动发现。
- `support/`：只服务测试的 fixture、工厂和辅助函数；不得被生产脚本反向依赖。

目录是目标结构，不代表必须机械创建每个文件。实施前先盘点现有 `describe` / `it` 场景，按真实依赖拆分；若某层只有极少内容且独立目录没有收益，可以合并并在 Skill 中记录理由。

## 3. 实施任务清单

### P0：现状盘点

- [ ] 重新核对 main 的 HEAD、当前文件清单、`package.json` 脚本和 PR Workflow 路径筛选。
- [ ] 逐项盘点 `tests/releaseTime.test.ts` 的测试场景，标记纯逻辑测试与 Git / 文件系统集成测试。
- [ ] 确认 E2E 入口、共享 helper、helper 单测的完整依赖关系。
- [ ] 记录迁移前测试基线；不得把历史 CI 结果冒充本次基线。

### P1：测试分层迁移

- [ ] 将纯逻辑测试迁入 `tests/unit/`。
- [ ] 将依赖临时 Git 仓库、Index、工作区或真实文件读写的测试迁入 `tests/integration/`。
- [ ] 将 E2E 专用入口迁入 `tests/e2e/gitHook.ts`。
- [ ] 将 E2E 与测试共用的 helper 迁入 `tests/support/`；生产代码不得导入 `tests/`。
- [ ] 将 helper 的单元测试放入 `tests/unit/`，修正导入路径。
- [ ] 保持测试语义、断言、fixture 清理和错误边界不变；仅在必要时调整文件组织。

### P2：执行入口与 CI 同步

- [ ] 将 `package.json#scripts.test:hook-e2e` 更新为新的 E2E 入口。
- [ ] 更新 `.github/workflows/pull_request_check.yml` 的 Hook E2E 变更路径匹配规则，覆盖 E2E 入口及其 support helper。
- [ ] 检查目录迁移后普通 `bun test` 只发现预期的 `.test.ts` 文件，不会执行 E2E 入口。
- [ ] 保持 E2E 显式执行，不加入 `prepare`、`bun install` 或普通本地 `git commit` 生命周期。
- [ ] 保持 PR Workflow 对所有 PR 执行必需检查，不引入 Workflow 级 `paths` 过滤。

### P3：验证与验收

- [ ] 先运行迁移前记录的测试基线，再执行迁移；迁移后对比测试发现数量与场景数量。
- [ ] 运行 `bun test`，确认单元与集成测试完整执行且 E2E 入口未被自动发现。
- [ ] 显式运行 `bun run test:hook-e2e`，确认真实安装、Hook 安装检查、正向提交同步和冲突拒绝场景通过。
- [ ] 运行 `bun run check`、`bun fmt --check`、`bun lint`。
- [ ] 检查完整 diff：确认没有测试断言丢失、没有生产代码依赖 `tests/`、没有误触发普通测试的 E2E 入口。
- [ ] 检查 PR Workflow 的路径匹配：E2E 入口和 support helper 变更必须触发 E2E，普通文档变更不得触发。
- [ ] 仅依据本次实际运行记录填写验证结果；未运行项目保持未勾选。

## 4. 风险与停止条件

- [ ] 如果拆分需要改动测试逻辑或生产代码，先暂停并单独说明原因，不把目录整理扩大成行为重构。
- [ ] 如果 Bun 的测试发现规则与预期不同，先验证实际发现行为，再调整命名或脚本；不凭猜测配置。
- [ ] 如果路径筛选变更可能导致 E2E 漏跑，先补充路径规则测试或可复现验证。
- [ ] 如果迁移导致测试数量或断言数量下降，必须解释并证明不是覆盖丢失后才能验收。
- [ ] 不执行 force-push，不改写既有提交历史。

## 5. 交付清单

- [ ] 测试目录按 Unit / Integration / E2E / Support 职责整理。
- [ ] `package.json` 和 PR Workflow 的执行入口、路径筛选同步更新。
- [ ] 项目 Skill 与实际目录保持一致。
- [ ] PR 描述按类别维护 Checklist，记录迁移范围、验证命令和真实 CI 结果。
- [ ] 所有提交正常追加；每个由 ChatGPT 创建的提交附带 `Co-authored-by: ChatGPT <noreply@openai.com>`。
