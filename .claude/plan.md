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
- [x] 最终 push Workflow 全部步骤通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51913565009>。
- [x] 最终 PR Workflow 全部步骤通过：<https://github.com/cjy0812/Ling033_GKD_Rules/actions/runs/51913213827>。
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
- [x] **A7**：新增 `scripts/releaseTime.test.ts`，17 项回归测试、30 次断言全部通过。

### P2：边界行为与文档生成

- [x] **A5**：比较前规范化 Cron，兼容前导零和多余空格；不支持的范围、列表、步长表达式明确拒绝。
- [x] **A6**：PR 变更范围以 merge-base(base, head)..head 计算；push 使用 push 事件语义。
- [x] **B2**：同步后单独刷新根 README 徽章，不触发完整订阅构建，不改动 dist 产物。

### P3：展示与状态准确性

- [x] **B3**：发布时间与 timezone 徽章值使用 `encodeURIComponent`；Shields 消息中的连字符再转义为双连字符，覆盖 `America/Port-au-Prince`。
- [x] **B4**：修正无证据的推送成功状态；当前状态均按实际 Workflow 运行和提交记录标注。

### 明确暂缓

- [ ] **B1**：Cron 支持范围的模板说明暂缓，遵守用户此前对 Template.md / README 配置规则的决定；本轮不改模板配置说明。

### 其他 Review 意见

- [x] Codex：`bun.lock` 已包含 `yaml@2.9.1`，且 `bun install --frozen-lockfile` 在最终 CI 通过，无需重复改锁文件。
- [x] Codex：README 与 Cron 时间从 `gkdRelease.schedule` 动态读取，不再硬编码 04:00。

## 范围约束

- 不新增独立 Workflow。
- 不改变 `build_release.yml` 的发布步骤。
- 不增加第三方依赖。
- 不改写既有 PR 历史；新增 Commit 采用正常追加方式。
- 不合并 PR；CI 结果与代码交付分开报告。
