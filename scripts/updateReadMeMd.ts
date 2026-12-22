// 使用脚本所在目录定位项目文件，避免依赖执行命令时的工作目录。
const root = `${import.meta.dir}/..`;

// 从 README.md 中解析出 GROUP_SIZE、GLOBALGROUP_SIZE 和 VERSION 的值
const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(`${root}/dist/README.md`).text();

  // 使用正则表达式匹配需要的值
  const groupSizeMatch = readmeContent.match(/\\|应用规则\\|(\\d+)\\|/);
  const globalGroupSizeMatch = readmeContent.match(/\\|全局规则\\|(\\d+)\\|/);
  const appSizeMatch = readmeContent.match(/\\|应用\\|(\\d+)\\|/);
  const versionMatch = readmeContent.match(/v(\\d+)/);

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
