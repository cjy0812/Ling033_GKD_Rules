// Read and update the generated README using Bun's native file APIs.
const root = `${import.meta.dir}/..`;

const parseReadMeMd = async () => {
  const readmeContent = await Bun.file(`${root}/dist/README.md`).text();

  const groupSizeMatch = readmeContent.match(/\|\s*应用规则\s*\|\s*(\d+)\s*\|/);
  const globalGroupSizeMatch = readmeContent.match(
    /\|\s*全局规则\s*\|\s*(\d+)\s*\|/,
  );
  const appSizeMatch = readmeContent.match(/\|\s*应用\s*\|\s*(\d+)\s*\|/);
  const versionMatch = readmeContent.match(/v(\d+)/);

  return {
    APP_SIZE: appSizeMatch ? appSizeMatch[1] : '',
    GROUP_SIZE: groupSizeMatch ? groupSizeMatch[1] : '',
    GLOBALGROUP_SIZE: globalGroupSizeMatch ? globalGroupSizeMatch[1] : '',
    VERSION: versionMatch ? versionMatch[1] : '',
  };
};

export const updateReadMeMd = async () => {
  const { APP_SIZE, GROUP_SIZE, GLOBALGROUP_SIZE, VERSION } =
    await parseReadMeMd();

  const mdTemplate = await Bun.file(`${root}/Template.md`).text();
  const readMeMdText = mdTemplate
    .replaceAll('{{APP_SIZE}}', APP_SIZE)
    .replaceAll('{{GROUP_SIZE}}', GROUP_SIZE)
    .replaceAll('{{GLOBALGROUP_SIZE}}', GLOBALGROUP_SIZE)
    .replaceAll('{{VERSION}}', VERSION);

  await Bun.write(`${root}/README.md`, readMeMdText);
};
