import { formatReleaseTime, getReleaseConfig } from './releaseTime';

// 使用脚本所在目录定位项目文件，避免依赖执行命令时的工作目录。
// Resolve project files from this script instead of the current shell directory.
const root = import.meta.dir + '/..';

// Shields 将消息中的连字符解释为字段分隔符，使用双连字符转义。
// Shields treats hyphens as separators; double them inside badge messages.
export const encodeBadgeValue = (value: string) =>
  encodeURIComponent(value).replaceAll('-', '--');

// 仅替换根 README 的两个 Schedule 徽章，保留其他生成内容。
// Update only the two Schedule badges and preserve the rest of README.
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
    return content.replace(pattern, (_match, prefix, suffix) =>
      prefix + value + suffix,
    );
  };

  const withReleaseTime = replaceBadge(
    source,
    new RegExp(
      String.raw\`^(\\[!\\[发布时间\\]\\(https://img\\.shields\\.io/badge/发布时间-)([^)]*)(-red\\)\\]\\(package\\.json#gkdRelease/schedule\\))$\`,
      'm',
    ),
    encodeBadgeValue(formatReleaseTime(releaseConfig)),
    'release time',
  );
  return replaceBadge(
    withReleaseTime,
    new RegExp(
      String.raw\`^(\\[!\\[时区\\]\\(https://img\\.shields\\.io/badge/时区-)([^)]*)(-yellow\\)\\]\\(package\\.json#gkdRelease/timezone\\))$\`,
      'm',
    ),
    encodeBadgeValue(releaseConfig.timezone ?? 'UTC'),
    'timezone',
  );
};

// 从构建产物 README 中提取统计数据和版本号。
// Read generated statistics and version from the build artifact README.
const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(root + '/dist/README.md').text();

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

// 从统一配置源渲染发布时间，避免再次解析生成后的 Workflow。
// Render release details from the single config source, not from generated YAML.
export const updateReadMeMd = async () => {
  const [{ APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION }, releaseConfig] =
    await Promise.all([parseReadMeMd(), getReleaseConfig()]);

  const mdTemplatePath = root + '/Template.md';
  const readmeMdPath = root + '/README.md';
  const mdTemplate = await Bun.file(mdTemplatePath).text();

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

  // 豁免规则
  const stripped = readMeMdText
    .replace(/```[\s\S]*?```/g, '') // fenced code blocks
    .replace(/`[^`]*`/g, ''); // inline code

  // 未替换的模板变量应立即报错，避免生成不完整 README。
  // Fail fast if any template placeholder remains unresolved.
  const unresolved = stripped.match(/\{\{[^{}]+\}\}/);
  if (unresolved) {
    throw new Error('Unresolved README template placeholder: ' + unresolved[0]);
  }

  await Bun.write(readmeMdPath, readMeMdText);
};

// 允许 CI 在同步完成后单独刷新 README，不必重跑完整订阅构建。
// Let CI refresh badges without rerunning the full subscription build.
if (import.meta.main) {
  await updateReadMeMd();
}
