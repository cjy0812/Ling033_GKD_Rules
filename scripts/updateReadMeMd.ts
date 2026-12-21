/**
 * 根目录 README 统计信息同步模块。
 *
 * @gkd-kit/tools 生成 dist/README.md 后，本模块读取其中的应用数、规则组数和版本号，
 * 将这些值填入 Template.md 的占位符，最终写回根目录 README.md。
 */

// 以当前脚本所在位置定位项目根目录，不依赖执行命令时的工作目录。
const root = `${import.meta.dir}/..`;

/**
 * 从 dist/README.md 提取 README 徽章所需的统计信息。
 *
 * @returns 应用数量、应用规则组数量、全局规则组数量和订阅版本号。
 */
const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(`${root}/dist/README.md`).text();

  // 兼容 Markdown 表格分隔符两侧存在空格的写法。
  const groupSizeMatch = readmeContent.match(/\|\s*应用规则\s*\|\s*(\d+)\s*\|/);
  const globalGroupSizeMatch = readmeContent.match(
    /\|\s*全局规则\s*\|\s*(\d+)\s*\|/,
  );
  const appSizeMatch = readmeContent.match(/\|\s*应用\s*\|\s*(\d+)\s*\|/);
  const versionMatch = readmeContent.match(/v(\d+)/);

  const APP_SIZE = appSizeMatch ? appSizeMatch[1] : '';
  const GROUP_SIZE = groupSizeMatch ? groupSizeMatch[1] : '';
  const GLOBALGROUP_SIZE = globalGroupSizeMatch ? globalGroupSizeMatch[1] : '';
  const VERSION = versionMatch ? versionMatch[1] : '';

  return { APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION };
};

/**
 * 根据 Template.md 生成根目录 README.md。
 *
 * 注意：只更新仓库根目录 README.md，不直接修改 dist 中的订阅产物。
 */
export const updateReadMeMd = async () => {
  const { APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION } =
    await parseReadMeMd();

  const mdTemplatePath = `${root}/Template.md`;
  const readmeMdPath = `${root}/README.md`;

  // 读取带占位符的 README 模板。
  const mdTemplate = await Bun.file(mdTemplatePath).text();

  // 将构建产物中的真实统计值填入模板。
  const readMeMdText = mdTemplate
    .replaceAll('{{APP_SIZE}}', APP_SIZE)
    .replaceAll('{{GROUP_SIZE}}', GROUP_SIZE)
    .replaceAll('{{GLOBALGROUP_SIZE}}', GLOBALGROUP_SIZE)
    .replaceAll('{{VERSION}}', VERSION);

  // 写入根目录 README；dist 目录由 @gkd-kit/tools 单独管理。
  await Bun.write(readmeMdPath, readMeMdText);
};
