import { checkSubscription } from '@gkd-kit/tools';

import subscription from '../src/subscription';

const apiPackage = await import('@gkd-kit/api/package.json', {
  with: { type: 'json' },
});
const latestApiResponse = await fetch(
  'https://registry.npmjs.org/@gkd-kit%2Fapi/latest',
);
if (!latestApiResponse.ok) {
  throw new Error(
    `Failed to fetch latest @gkd-kit/api version: HTTP ${latestApiResponse.status}`,
  );
}

const latestApiData: unknown = await latestApiResponse.json();
if (
  typeof latestApiData !== 'object' ||
  latestApiData === null ||
  !('version' in latestApiData) ||
  typeof latestApiData.version !== 'string'
) {
  throw new Error('Invalid latest @gkd-kit/api registry response');
}

const latestApiVersion = latestApiData.version;
if (latestApiVersion !== apiPackage.version) {
  console.warn(
    `Warning: The @gkd-kit/api version in your project (${apiPackage.version}) does not match the latest version (${latestApiVersion}). Please update to ensure compatibility.\n`,
  );
}

checkSubscription(subscription);

export default subscription;
