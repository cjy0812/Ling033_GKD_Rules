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
- [x] 写入前重新读取文件，发现并发编辑则拒绝覆盖。
- [x] 保留 `--check` 只读检查和 `release:sync` 的 JSON → YAML 默认行为。

### GitHub Actions

- [x] 在现有 `check_fix_push.yml` 中先同步、再检查、最后提交并推送。
- [ ] 使用可排队的并发策略，避免 pending run 被新事件替换。
- [x] PR Workflow 在检查前临时同步，不向 PR 分支写入。
- [x] PR 检查明确使用只读权限。
- [x] 保持原有发布 Workflow 的发布逻辑不变。

### 文档与 Skill

- [x] 修正模板中 Release Schedule 的编辑说明，明确 JSON 与 YAML 两个入口及冲突规则。
- [x] 根据更新后的模板与 dist 统计重新生成根目录 README.md。
- [x] 保存 GitHub Actions 实践摘要与上游来源，供后续 Agent 复用。

### 验证与交付

- [x] `bun install --frozen-lockfile` 成功（CI 已验证）。
- [x] `bun run check` 成功（CI 已验证，最终结果见 PR 描述）。
- [x] `bun fmt` 与 `bun run lint:fix` 成功（CI 已验证，最终结果见 PR 描述）。
- [ ] 自动修复结果已提交并推送（此前运行的 push 步骤为 skipped，尚无成功证据）。
- [x] PR 检查在自动格式化后的提交上通过（CI 已验证）。
- [ ] JSON-only、YAML-only、双边一致/冲突等独立场景通过自动化测试。
- [ ] 非法 Cron、非法 timezone、并发编辑保护等边界场景通过自动化测试。
- [ ] 首次多 Commit push、基准缺失、force-push、PR merge-base 场景通过自动化测试。
- [ ] JSON-only 变更触发 Workflow 文件更新的真实远端推送验证。

## PR Review 修复计划（2026-12-26）

### P1：同步正确性与可靠性

- [ ] **A1**：在隔离测试分支验证实际 Actions 凭据能否推送 Workflow 文件；没有运行证据前不标记通过，也不虚构可用凭据。
- [ ] **A2**：普通 push 使用完整 before..head 范围；首次分支 push 汇总事件中全部 commits 的文件变更；基准缺失或 force-push 无法可靠识别时 fail closed。
- [ ] **A3**：将分支级 concurrency 改为 `queue: max`，覆盖连续快速 push 场景；注意 GitHub 队列上限为 100。
- [ ] **A4**：从同一份 package.json 原始快照读取配置并作为写入前校验基线，消除二次读取造成的并发覆盖窗口。
- [ ] **A7**：新增 Bun 原生回归测试，覆盖双向同步、冲突、漂移、非法输入、并发保护及 Git 变更范围识别。

### P2：边界行为与文档生成

- [ ] **A5**：比较前规范化支持范围内的 Cron，兼容前导零和多余空格。
- [ ] **A6**：PR 变更范围以 merge-base(base, head)..head 计算；push 仍使用 push 事件语义。
- [ ] **B2**：同步成功后刷新根 README 徽章，不触发完整订阅构建，不改动无关 dist 产物。

### P3：展示与状态准确性

- [ ] **B3**：发布时间与 timezone 徽章值按单个 URL path segment 编码。
- [ ] **B4**：本计划只把有实际运行证据的步骤标记完成；此前 push 步骤 skipped，不计作推送成功。

### 明确暂缓

- [ ] **B1**：Cron 支持范围的模板说明暂缓，遵守用户此前对 Template.md / README 配置规则的暂缓决定；本轮不改模板配置说明。

## 范围约束

- 不新增独立 Workflow。
- 不改变 `build_release.yml` 的发布步骤。
- 不增加第三方依赖。
- 不改写既有 PR 历史；新增 Commit 采用正常追加方式。
- 不合并 PR；CI 结果与代码交付分开报告。
