# Release Schedule 配置同步计划

## 目标

- [x] 以 `package.json#gkdRelease` 作为定时发布配置的唯一来源。
- [x] `.github/workflows/build_release.yml` 保留 GitHub Actions 必需的静态配置，由同步脚本生成。

## 最小改动范围

- [x] 修正 `release:sync` 指向不存在脚本的问题，复用现有 `scripts/releaseTime.ts`。
- [x] 让 `releaseTime.ts` 读取 `gkdRelease.schedule`，生成 Cron 与时区。
- [x] 增加只读检查模式，并接入现有 `bun run check`；不新增 workflow。
- [x] 检查只比较 `on.schedule` 的 Cron 与 timezone，不覆盖或校验整个 YAML。
- [x] 漂移时 CI 失败并给出期望值、实际值和修复命令；CI 不自动改文件。

## 验证

- [x] 当前 YAML 与 JSON 配置一致，GitHub Actions 中的项目检查通过。
- [ ] 尚未单独演练“手动修改 YAML 后检查失败”的负向场景。
- [ ] 尚未单独执行两次 `release:sync` 验证幂等性。

## 范围约束

- 暂不修改 README 模板配置说明、发布流程其他逻辑及无关文件。
