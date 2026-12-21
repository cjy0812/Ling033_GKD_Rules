/**
 * 订阅构建前的校验入口。
 *
 * 先检查项目使用的 @gkd-kit/api 是否落后于 npm 最新版本，再校验订阅结构；
 * build.ts 会导入默认导出的订阅对象，交给 @gkd-kit/tools 生成 dist。
 */
import {
  checkApiVersion,
  checkSubscription,
} from '@gkd-kit/tools';

import subscription from '../src/subscription';

// 复用 GKD 工具包提供的 API 版本检查，避免自行请求 npm registry 和重复解析响应。
await checkApiVersion();

// 校验订阅定义是否符合 GKD 订阅结构与约束。
checkSubscription(subscription);

// 导出已校验的订阅，供 scripts/build.ts 直接构建。
export default subscription;
