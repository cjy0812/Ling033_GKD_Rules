import { formatReleaseTime, getReleaseConfig } from './releaseTime';

// 让 CLI 与 Git Hook 从同一仓库根目录读取文件，不受调用者当前目录影响。
// Keep CLI and Git Hook paths anchored to the repository, not the caller's cwd.
const root = import.meta.dir + '/..';

// Shields 将消息中的连字符解释为字段分隔符，使用双连字符转义。
// Shields treats hyphens as separators; double them inside badge messages.
export const encodeBadgeValue = (value: string) =>
  encodeURIComponent(value).replaceAll('-', '--');

// pre-commit 只需反映 Schedule 配置；局部替换可避免重跑订阅构建或覆盖 README 其他内容。
// pre-commit only needs fresh schedule badges; avoid rebuilding subscriptions or replacing unrelated README content.
export const renderReleaseBadges = (
  source: string,
  releaseConfig: Awaited<ReturnType<typeof getReleaseConfig>>,
) => {
  const replaceBadge = (
    content: string,
    pattern: RegExp,
    value: string,
    name: string,
  ) => {
    if (!pattern.test(content)) {
      throw new Error('README is missing the ' + name + ' Schedule badge.');
    }
    return content.replace(
      pattern,
      (_match, prefix, _oldValue, suffix) => prefix + value + suffix,
    );
  };

  const withReleaseTime = replaceBadge(
    source,
    new RegExp(
      '^(\\[!\\[发布时间\\]\\(https://img\\.shields\\.io/badge/发布时间-)([^)]*)(-red\\)\\]\\(package\\.json#gkdRelease/schedule\\))$',
      'm',
    ),
    encodeBadgeValue(formatReleaseTime(releaseConfig)),
    'release time',
  );
  return replaceBadge(
    withReleaseTime,
    new RegExp(
      '^(\\[!\\[时区\\]\\(https://img\\.shields\\.io/badge/时区-)([^)]*)(-yellow\\)\\]\\(package\\.json#gkdRelease/timezone\\))$',
      'm',
    ),
    encodeBadgeValue(releaseConfig.timezone ?? 'UTC'),
    'timezone',
  );
};

// 完整 README 的统计值来自订阅构建产物；Template.md 才是根 README 的内容源。
// Full README statistics come from build output; Template.md remains the root README source.
const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(root + '/dist/README.md').text();

  // 使用正则表达式匹配需要的值。
  // Extract the generated statistics with the required table patterns.
  const groupSizeMatch = readmeContent.match(/\|应用规则\|(\d+)\|/);
  const globalGroupSizeMatch = readmeContent.match(/\|全局规则\|(\d+)\|/);
  const appSizeMatch = readmeContent.match(/\|应用\|(\d+)\|/);
  const versionMatch = readmeContent.match(/v(\d+)/);

  const APP_SIZE = appSizeMatch ? appSizeMatch[1] : '';
  const GROUP_SIZE = groupSizeMatch ? groupSizeMatch[1] : '';
  const GLOBALGROUP_SIZE = globalGroupSizeMatch ? globalGroupSizeMatch[1] : '';
  const VERSION = versionMatch ? versionMatch[1] : '';

  return { APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION };
};

// 完整生成路径：用 Template.md 替换统计、版本和发布配置占位符，再整体写入根 README。
// Full generation renders Template.md placeholders, then writes the complete root README.
export const updateReadMeMd = async () => {
  const [{ APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION }, releaseConfig] =
    await Promise.all([parseReadMeMd(), getReleaseConfig()]);

  const mdTemplatePath = root + '/Template.md';
  const readmeMdPath = root + '/README.md';
  // 读取模板文件；根 README 的内容来源始终是 Template.md。
  // Read the source template; Template.md remains the source of the root README.
  const mdTemplate = await Bun.file(mdTemplatePath).text();

  // 替换模板中的占位符，生成完整 README 内容。
  // Replace template placeholders to render the complete README.
  const readMeMdText = mdTemplate
    .replaceAll('{{APP_SIZE}}', APP_SIZE)
    .replaceAll('{{GROUP_SIZE}}', GROUP_SIZE)
    .replaceAll('{{GLOBALGROUP_SIZE}}', GLOBALGROUP_SIZE)
    .replaceAll('{{VERSION}}', VERSION)
    .replaceAll(
      '{{RELEASE_TIME}}',
      encodeBadgeValue(formatReleaseTime(releaseConfig)),
    )
    .replaceAll(
      '{{RELEASE_TIMEZONE}}',
      encodeBadgeValue(releaseConfig.timezone ?? 'UTC'),
    )
    .replaceAll(
      '{{RELEASE_WORKFLOW_PATH}}',
      encodeURI(releaseConfig.workflowPath),
    );

  // 代码示例中的花括号可能是普通文本，不应被误判为未替换的模板变量。
  // Ignore braces inside code examples when checking unresolved template placeholders.
  const stripped = readMeMdText
    .replace(/```[\s\S]*?```/g, '')
    .replace(/`[^`]*`/g, '');

  // 未替换的模板变量应立即报错，避免生成不完整 README。
  // Fail fast if any template placeholder remains unresolved.
  const unresolved = stripped.match(/\{\{[^{}]+\}\}/);
  if (unresolved) {
    throw new Error('Unresolved README template placeholder: ' + unresolved[0]);
  }

  // 写入 README.md 文件；此路径会整体更新生成结果。
  // Write the rendered template to README.md as a complete generated document.
  await Bun.write(readmeMdPath, readMeMdText);
};

// 直接执行脚本时走完整模板生成；Git Hook 则导入 renderReleaseBadges 做徽章级更新。
// CLI runs full template generation; Git Hooks import renderReleaseBadges for badge-only updates.
if (import.meta.main) {
  await updateReadMeMd();
}
