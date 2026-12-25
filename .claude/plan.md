# Release Schedule 配置同步计划

## 目标

- [ ] 以 `package.json#gkdRelease` 作为定时发布配置的唯一来源。
- [ ] `.github/workflows/build_release.yml` 仅保留 GitHub Actions 必需的静态配置，由同步脚本生成。

## 最小改动范围

- [ ] 修正 `release:sync` 指向不存在脚本的问题，复用现有 `scripts/releaseTime.ts`。
- [ ] 让 `releaseTime.ts` 真正读取 `gkdRelease.schedule`，生成 Cron 与时区。
- [ ] 增加只读检查模式，并接入现有 `bun run check`；不新增 workflow。
- [ ] 检查只比较 `on.schedule` 的 Cron 与 timezone，不覆盖或校验整个 YAML。
- [ ] 漂移时 CI 失败并给出期望值、实际值和修复命令；CI 不自动改文件。

## 验证

- [ ] 同步后再次运行同步，确认无额外差异（幂等）。
- [ ] 人为修改 YAML 的 Cron，确认检查失败并报告差异。
- [ ] 恢复 YAML 后确认检查通过。
- [ ] 运行项目现有检查命令。

## 范围约束

- 暂不修改 README 模板配置说明、发布流程其他逻辑及无关文件。
