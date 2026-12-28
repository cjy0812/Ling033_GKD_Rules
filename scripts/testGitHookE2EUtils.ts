// Normalize the disposable E2E workflow independently of the submitted schedule.
// 独立规范化 E2E 临时 Workflow，不继承 PR 中提交的发布时间。
export const normalizeBaselineWorkflow = (
  source: string,
  cron: string,
  timezone: string,
) => {
  const normalized = source
    .replace(/cron:\\s*['\"][^'\"]+['\"]/, "cron: '" + cron + "'")
    .replace(
      /timezone:\\s*['\"][^'\"]+['\"]/,
      "timezone: '" + timezone + "'",
    );

  if (
    !new RegExp("cron:\\s*['\"]" + cron.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "['\"]").test(normalized) ||
    !new RegExp("timezone:\\s*['\"]" + timezone.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "['\"]").test(normalized)
  ) {
    throw new Error('Could not normalize the disposable workflow schedule.');
  }
  return normalized;
};
