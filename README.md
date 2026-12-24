
现在您可编辑 [./src](./src/) 下的文件来自定义您的订阅, 构建后的订阅文件处于 [./dist](./dist/) 目录下

另外您必须修改 订阅详情 [./src/subscription.ts](./src/subscription.ts) 下的 id 字段, 否则可能会和其它订阅冲突, 填一个较大的随机数字即可

## 格式修复

项目将格式化与静态检查分开执行，避免职责混淆：

- `bun fmt`：格式化项目代码；使用 `bun fmt --check` 只检查格式、不修改文件。
- `bun lint`：执行静态检查；使用 `bun lint --fix --fix-suggestions` 自动应用安全修复及建议修复。
- `bun check`：执行 TypeScript 类型检查。

安装依赖时会自动配置 Git hooks：提交前分别对暂存文件执行静态检查修复和格式化，推送前运行完整订阅校验。CI 也分别执行格式检查与静态检查。

当您的代码存在错误时, 它会阻止您提交代码并输出具体错误以供您手动修复后再次提交

GitHub Actions 的写入权限由各工作流单独声明，无需默认开放整个仓库的写入权限：

- 自动格式修复工作流 `check_fix_push.yml` 和发布工作流 `build_release.yml` 使用 `permissions: contents: write`，仅授予仓库内容写入权限。
- PR 检查工作流使用 `permissions: contents: read`，只读即可。
- 正常情况下不需要在 Settings → Actions → General → Workflow permissions 中开启全局 Read and write permissions。
- 如果组织策略禁止工作流获得写入权限，仍需由组织管理员调整策略；工作流文件不能绕过组织级限制。

## 构建订阅

我们需要将 [./src](./src/) 分散的文件合并为一个 gkd.json5 的最终订阅文件并输出到 [./dist](./dist/) 目录下

推荐使用 github actions 进行构建, 在 [./.github/workflows](./.github/workflows) 下有 3 个工作流