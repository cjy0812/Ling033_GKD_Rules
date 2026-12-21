/**
 * 订阅构建入口。
 *
 * 依赖 check.ts 已完成 API 版本提示与订阅结构校验，再生成 dist 文件，
 * 最后根据生成的 dist/README.md 更新仓库根目录 README.md 的统计信息。
 */
import { updateDist } from '@gkd-kit/tools';

import subscription from './check';
import { updateReadMeMd } from './updateReadMeMd';

// 将源代码中的订阅定义编译为 GKD 客户端使用的 dist 文件。
await updateDist(subscription);

// 从生成的订阅说明提取统计值，并同步根目录 README。
await updateReadMeMd();
