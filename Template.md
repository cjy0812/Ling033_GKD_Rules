# Ling自用GKD订阅规则，偏细分与功能

[![Release](https://img.shields.io/badge/发行版-v{{VERSION}}-blue)](https://github.com/cjy0812/Ling033_GKD_Rules/releases/latest)
[![已适配应用](https://img.shields.io/badge/已适配应用-{{APP_SIZE}}-brightgreen)](./dist/README.md#应用规则)
[![全局规则组](https://img.shields.io/badge/全局规则组-{{GLOBALGROUP_SIZE}}-blueviolet)](./dist/README.md#全局规则)
[![应用规则组](https://img.shields.io/badge/应用规则组-{{GROUP_SIZE}}-orange)](./dist/README.md#应用规则)
[![发布时间](https://img.shields.io/badge/发布时间-{{RELEASE_TIME}}-red)](package.json#gkdRelease/schedule)
[![时区](https://img.shields.io/badge/时区-{{RELEASE_TIMEZONE}}-yellow)](package.json#gkdRelease/timezone)

> [!Warning]
> 本订阅由于与其中一个仓库撞车,故更换id `233 -> 114` GKD会出现**id不同问题**无法更新,请在仓库查看详情更新链接并重新开启需要的规则

## 📢声明

- **禁止在国内平台传播**
- **本仓库仅供本人学习使用**
- **精力有限，随缘更新**

## 🚀订阅链接

> [!Warning]
> 旧cf订阅链接已作废 **请使用下面新cf链接** 使用其他订阅源链接不受此影响

- CloudFlare源 (链接已对国内优选加速)

```txt
https://gkd.chenge.eu.org/233/gkd.json5
```

- Github源:

```txt
https://github.com/cjy0812/Ling033_GKD_Rules/raw/refs/heads/main/dist/gkd.json5
```

<details>
<summary>备用订阅源</summary>

- xget源(CF?):

```txt
https://xget.xi-xu.me/gh/cjy0812/Ling033_GKD_Rules/raw/main/dist/gkd.json5
```

- jsdelivr源（cn不稳定/滞后约24h）:

```txt
https://fastly.jsdelivr.net/gh/cjy0812/Ling033_GKD_Rules@main/dist/gkd.json5
```

</details>

---

## 🌈其他

### GKD相关

- 在 [GKD官网](https://gkd.li/) 查看 [GKD基础使用教程](https://gkd.li/guide/) 、[常见问题](https://gkd.li/guide/faq) 以及 [API文档](https://gkd.li/api/)

- 查看 [规则编写教程](https://github.com/Snoopy1866/notebook/blob/main/04%20Others/GKD%20%E8%A7%84%E5%88%99%E7%BC%96%E5%86%99%E6%95%99%E7%A8%8B/gkd-rule-tutorial.md) By [@Snoopy1866](https://github.com/Snoopy1866)

- 如何编写订阅/贡献此项目 -> 查看 [贡献指南](https://github.com/Lin-arm/GKD_subscription/blob/main/CONTRIBUTING.md)

### GKD规则编写工具/插件/模板

- 使用 [GKD网页审查工具增强脚本](https://github.com/adproqwq/MakeGKDInspectBetter) 可以高度自定义从网页复制出来的规则，提高规则编写效率

- 使用 [GKD订阅模板](https://github.com/gkd-kit/subscription-template) 快速构建自己的订阅

## 🎉感谢以下项目

- [gkd-kit/subscription](https://github.com/gkd-kit/subscription)
- [Lin-arm/GKD_subscription](https://github.com/Lin-arm/GKD_subscription)
- [AIsouler/GKD_subscription](https://github.com/AIsouler/GKD_subscription)

## 🥇感谢以下开发者的贡献

![img](https://contrib.rocks/image?repo=cjy0812/Ling033_GKD_Rules&max=200&_v={{VERSION}})

<!-- repobeats 已失效 -->
<!-- ![Alt](https://repobeats.axiom.co/api/embed/db6f46a4bdc4e760fb51976db276f1febef5bdce.svg "报告分析图") -->

## 📈Star History

<!-- [![Star History Chart](https://api.star-history.com/chart?repos=cjy0812/Ling033_GKD_Rules&type=date&legend=top-left)](https://www.star-history.com/?repos=cjy0812%2FLing033_GKD_Rules&type=date&legend=top-left) -->

[![Star History Chart](https://starhistory.link/cjy0812/Ling033_GKD_Rules.svg?theme=rose&style=glass)](https://starhistory.link/cjy0812/Ling033_GKD_Rules)

---

# 模板定制

## 配置环境

请安装 **Bun 1.5.0 或更高版本**，并使用 VS Code 打开项目。本项目使用 Bun 内置的 JavaScript/TypeScript 运行时、包管理器、类型检查器、格式化器和 Lint。

> [!IMPORTANT]
> `package.json` 的 `engines.bun` 声明最低兼容版本；GitHub Actions 自动使用 Bun 最新稳定版，无需额外维护 `.bun-version`。

- Bun <https://bun.com/docs/installation>
- VS Code <https://code.visualstudio.com>

安装好后使用模板, 假设您刚刚使用 `Use this template` 创建的仓库是 `https://github.com/[username]/subscription`

接下来下载并初始化环境

```shell
git clone https://github.com/[username]/subscription
cd subscription
bun install
```

如果因为网络问题安装失败, 可以使用阿里**镜像源**重新安装：

```sh
bun install --registry=https://registry.npmmirror.com
```

![SnowShot_2026-12-25_15-14-54](https://github.com/user-attachments/assets/83913411-4372-4afc-b0fe-7cb7a3f94348)

至此环境已在 `subscription` 目录下初始化完毕, 使用 VS Code 打开目录即可开始开发

接下来下面所有的示例链接都基于 `username/subscription`, 请自行替换后打开

`bun install` 用于安装依赖, 如果您的 [./package.json](./package.json) 发生变化, 则需要再次运行 `bun install`

---

如果您无法安装或初始化 Bun 环境, 那可以直接使用 github 网页编辑文件后在线提交, 点击下面链接即可在线编辑

<https://github.com/[username]/subscription/edit/main/src/subscription.ts>

![image](https://github.com/gkd-kit/gkd/assets/38517192/6a724cd9-b2cd-429d-bf2e-87f2c8b3d566)

## 目录结构

- 订阅详情 [./src/subscription.ts](./src/subscription.ts)
- 全局规则 [./src/globalGroups.ts](./src/globalGroups.ts)
- 规则分类 [./src/categories.ts](./src/categories.ts)
- 应用规则 [./src/apps](./src/apps/)

在 VS Code 内使用鼠标悬浮在任意字段上即可查看注释说明, 也可在 <https://gkd.li/api> 搜索查看

![image](https://github.com/gkd-kit/gkd/assets/38517192/35400b43-0d79-4a67-bd4c-6915613488db)

现在您可编辑 [./src](./src/) 下的文件来自定义您的订阅, 构建后的订阅文件处于 [./dist](./dist/) 目录下

> [!WARNING]
> 您必须修改 订阅详情 [./src/subscription.ts](./src/subscription.ts) 下的 id 字段
> 否则可能会和其它订阅冲突, 填一个较大的随机数字即可,有条件可以在github上搜索相同tag仓库对比你想要的id是否重复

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

我们使用其中的 `build_release.yml` 构建并发布。

**修改定时发布时间：**推荐编辑 `package.json` 中的 `gkdRelease.schedule` 与 `gkdRelease.timezone`。手动运行 `bun run release:sync` 可将 JSON 配置同步到 `.github/workflows/build_release.yml`；正常提交时，已安装的本地 `pre-commit` Hook 会根据暂存区的变更方向自动双向同步：只修改 JSON 时更新 Workflow，只修改 Workflow 时更新 JSON。两边同时修改时，只有 Cron 与 timezone 一致才允许提交。直接通过 GitHub 网页编辑不会触发本地 Hook；CI 只执行只读一致性检查，不会反向同步，因此网页端修改 Workflow 后若未同步 `package.json`，检查会失败。README 顶部的发布时间徽章从 `package.json` 读取。\n\n**Cron 支持范围：**当前只支持五字段格式 `minute hour day-of-month month day-of-week`，每个字段只能是单个十进制整数或 `*`。数字范围依次为 `0–59`、`0–23`、`1–31`、`1–12`、`0–6`。例如 `0 4 * * *` 受支持；范围 `1-5`、列表 `1,3,5`、步长 `*/5` 均不支持。原因是 `package.json#gkdRelease.schedule` 只能用单个数字或 `null` 表示 `*`，无法表达组合字段。若要扩展 Cron 语法，必须先扩展 JSON 配置模型，再同步扩展解析校验及 JSON 与 Workflow 的双向转换逻辑，不能只在 Workflow 中使用复杂表达式。

例如北京时间每天 04:00，对应配置为：

```json
{
  "gkdRelease": {
    "schedule": {
      "minute": 0,
      "hour": 4,
      "dayOfMonth": null,
      "month": null,
      "dayOfWeek": null
    },
    "timezone": "Asia/Shanghai"
  }
}
```

GitHub Actions 读取的是 Workflow 中静态的 Cron 与 timezone，因此同步后的 YAML 仍是实际触发配置。

打开 <https://github.com/[username]/subscription/actions/workflows/build_release.yml>

然后点击右侧的 `Run workflow` 即可运行并发布

![image](https://github.com/gkd-kit/gkd/assets/38517192/bbaf5113-8ab3-4be0-9a79-ee7a7389a58c)

构建后订阅将输出到 dist 目录下, gkd.json 的文件订阅地址如下, 复制后到 GKD 添加即可

```txt
https://raw.githubusercontent.com/[username]/subscription/main/dist/gkd.json5
```

## 镜像加速

raw.githubusercontent.com 在大陆的访问常常无法访问

您可以换成 <https://cdn.jsdelivr.net/gh/[username]/subscription@main/dist/gkd.json5> 加速访问

如果无法访问 raw.githubusercontent.com 和 fastly.jsdelivr.net, 可以使用 CloudFlare 托管加速访问

## CloudFlare 中国大陆加速访问

### 前置条件:

- 一个 CloudFlare 账号
- 一个 自定义域名(可选，如果没有用自带也可以，就是没有中国大陆优选加速)

### 仓库添加`wrangler.toml`

请在仓库根目录下添加 `wrangler.toml` 文件, 内容如下示例，根据情况修改

```toml
name = "ling033-gkd-rules"          # ← 必须和你在 Cloudflare 创建 Worker 时填的项目名称**完全一致**（小写+连字符）
compatibility_date = "2026-04-08"

[assets]
directory = "./dist"               # 关键！指向你的 JSON5 文件所在目录
# not_found_handling = "404-page"  # 可选，你的订阅文件通常不需要
```

### 创建Worker

- 登录 CloudFlare 账号
- `Worker和Pages` - `创建应用程序`
  <img width="1565" height="733" alt="Image" src="https://github.com/user-attachments/assets/ca10816e-ddc7-4058-b642-892c7ceba7dd" />
- 选择`Continue with GitHub`
  <img width="912" height="481" alt="Image" src="https://github.com/user-attachments/assets/6a324a4a-e97b-43d0-bdb1-a307921cbf63" />
- 选择自己的账号`username`在下面选择自己的 `subscription` 仓库, 点击`下一步` 即可创建应用程序
  <img width="943" height="587" alt="Image" src="https://github.com/user-attachments/assets/e87f9a9d-6515-4ad9-8ca9-97792e57b0f6" />
- 修改项目名称务必和`wrangler.toml`里`name`相同，删掉`构建命令`，注意项目名称`小写`只能使用`-`后点击`部署`。
  <img width="938" height="588" alt="Image" src="https://github.com/user-attachments/assets/739b7c07-3531-4ea9-9a81-71389db9864d" />

### Worker设置

- 禁用`自带域名`没有自定义域名的不要禁用(你需要ta!!!)
  <img width="1034" height="232" alt="Image" src="https://github.com/user-attachments/assets/2910c26e-9421-49f1-8cef-c2cee3c31b63" />
- 为了防止一提交就构建我们需要现在检测变动构建路径为产物构建我们需要限制构建产物的路径
  <img width="1424" height="842" alt="Image" src="https://github.com/user-attachments/assets/1c53e855-5fe2-4b5b-9e92-5cc63dee85f1" />
- 到这里没有自定义域名, 就可以使用CF自带域名了，下面不用看了直接看结尾。

### 大陆优选加速

有自己域名的可以进行下一步了
`设置`-`+添加`-`路由`-`区域`选择`自己的域名`-路由填写一个自己喜欢的子域名，自己的根域也不是不行，你开心就好~然后给点击`添加路由`
<img width="972" height="913" alt="Image" src="https://github.com/user-attachments/assets/0504db01-9ba3-48ed-88f9-efc8140e1243" />

### 添加CNAME记录到优选加速域名

[CM大佬收集的优选加速域名](https://cf.090227.xyz/)
<img width="1571" height="661" alt="Image" src="https://github.com/user-attachments/assets/da449271-8810-482c-b775-7b502ecfd3cb" />

### 结尾

至此你可以在你的域名后面加上`/gkd.json5`即可访问

## 自定义配置文件

注意: **大多数情况下, 你不需要自定义, 使用默认配置时, 下面此节教程无需了解**

你可以在 [./package.json](./package.json) 下添加 gkd 属性配置自定义构建选项

```json
{
  "gkd": {
    "outDir": "dist",
    "file": "gkd.json5",
    "versionFile": "gkd.version.json5",
    "changelog": "CHANGELOG.md",
    "README.md": "README.md"
  }
}
```

这个 gkd 属性的类型如下

```ts
/**
 * @default package.json.gkd
 */
type GkdConfig = {
  /**
   * @default 'dist'
   */
  outDir?: string;
  /**
   * @default 'gkd.json5'
   */
  file?: string;
  /**
   * @default 'gkd.version.json5'
   */
  versionFile?: string;
  /**
   * @default 'CHANGELOG.md'
   */
  changelog?: string;
  /**
   * @default 'README.md'
   */
  readme?: string;
};
```

如果不想写配置文件, 也可以将这个参数直接传递给 `@gkd-kit/tools` 的 `updateDist` 函数

手动传递参数的时候, 你必须显式将路径(非文件名)参数传递给 [./.github/workflows/build_release.yml](./.github/workflows/build_release.yml) 下的 `updatePkgVersion` 和 `stdoutGkdVersion` 函数
