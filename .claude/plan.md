# Release Schedule 双向同步计划

## 已确认的行为

- [x] 保留 `package.json#gkdRelease` 与 Workflow 两个编辑入口。
- [x] 本次只改 `package.json` 时，由 JSON 同步到 Workflow。
- [x] 本次只改配置的 Workflow 时，由 YAML 反向同步到 JSON。
- [x] 两边都改时先检查一致性；不一致立即报错，不自动覆盖任何一边。
- [x] 两边都未改时只做只读一致性检查。
- [x] 只管理 `on.schedule` 的 Cron 与 timezone，不重写其他 Workflow 配置。

## 实施 Checklist

### 脚本与数据一致性

- [x] 复用 `scripts/releaseTime.ts`，新增基于 Git 变更方向的同步入口。
- [x] YAML 反向解析仅接受当前 JSON 配置模型支持的五段数字 Cron 与通配符。
- [x] 校验 timezone 与 Cron 字段范围，非法配置直接失败。
- [x] 写入前重新读取文件，发现并发编辑则拒绝覆盖。
- [x] 保留 `--check` 只读检查和 `release:sync` 的 JSON → YAML 默认行为。

### GitHub Actions

- [x] 在现有 `check_fix_push.yml` 中先同步、再检查、最后提交并推送。
- [x] 按分支串行执行自动修复任务，避免并发推送。
- [x] PR Workflow 在检查前临时同步，不向 PR 分支写入。
- [x] PR 检查明确使用只读权限。
- [x] 保持原有发布 Workflow 的发布逻辑不变。

### 文档与 Skill

- [x] 修正模板中 Release Schedule 的编辑说明，明确 JSON 与 YAML 两个入口及冲突规则。
- [x] 根据更新后的模板与 dist 统计重新生成根目录 README.md。
- [x] 保存 GitHub Actions 实践摘要与上游来源，供后续 Agent 复用。

### 验证与交付

- [x] GitHub Actions 安装依赖 `bun install --frozen-lockfile` 成功（CI 已验证）。
- [x] `bun run check` 成功（CI 已验证，最终结果见 PR 描述）。
- [x] `bun fmt` 与 `bun run lint:fix` 成功（CI 已验证，最终结果见 PR 描述）。
- [x] 自动修复结果提交并推送成功（CI 已验证，最终结果见 PR 描述）。
- [x] PR 检查在自动格式化后的提交上通过（CI 已验证，最终运行链接见 PR 描述）。
- [ ] JSON 单边修改：验证 YAML 自动更新。
- [ ] YAML 单边修改：验证 JSON 自动更新。
- [ ] 两边同时修改且一致：验证通过。
- [ ] 两边同时修改且不一致：验证失败且不覆盖文件。
- [ ] 两边未修改但已有漂移：验证检查失败。
- [ ] 非法 Cron、非法 timezone、非支持的 Cron 表达式：验证失败。
- [ ] 并发编辑保护：验证不会覆盖后续文件改动。
- [x] GitHub Actions 的 PR 检查与 push 检查通过（CI 已验证，最终运行链接见 PR 描述）。

## 提交记录

- [x] 本次实施内容已整理为单一功能提交，保留原 PR 的既有提交历史。
- [x] PR 保持 Open，未执行合并。

## 范围约束

- 不新增独立 Workflow。
- 不改变 `build_release.yml` 的发布步骤。
- 不增加依赖，不重构无关脚本。
- 不合并 PR；CI 结果与代码交付分开报告。
