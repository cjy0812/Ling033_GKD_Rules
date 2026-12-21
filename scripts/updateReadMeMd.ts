// 从 dist/README.md 中解析订阅统计信息，并使用 Bun 原生文件 API 更新 README.md。
const root = `${import.meta.dir}/..`;

// 从 README.md 中解析出 GROUP_SIZE、GLOBALGROUP_SIZE 和 VERSION 的值
const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(`${root}/dist/README.md`).text();

  // 使用正则表达式匹配需要的值，兼容表格单元格两侧的空格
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

// 更新 README.md 的模板内容并写入文件
export const updateReadMeMd = async () => {
  const { APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION } =
    await parseReadMeMd();

  const mdTemplatePath = `${root}/Template.md`;
  const readmeMdPath = `${root}/README.md`;

  // 读取模板文件
  const mdTemplate = await Bun.file(mdTemplatePath).text();

  // 替换模板中的占位符
  const readMeMdText = mdTemplate
    .replaceAll('{{APP_SIZE}}', APP_SIZE)
    .replaceAll('{{GROUP_SIZE}}', GROUP_SIZE)
    .replaceAll('{{GLOBALGROUP_SIZE}}', GLOBALGROUP_SIZE)
    .replaceAll('{{VERSION}}', VERSION);

  // 写入 README.md 文件
  await Bun.write(readmeMdPath, readMeMdText);
};
