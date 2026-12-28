import { isMap, isSeq, parseDocument } from 'yaml';

// Normalize the disposable E2E workflow independently of the submitted schedule.
// 独立规范化 E2E 临时 Workflow，不继承 PR 中提交的发布时间。
export const normalizeBaselineWorkflow = (
  source: string,
  cron: string,
  timezone: string,
) => {
  const document = parseDocument(source, { version: '1.2' });
  if (document.errors.length > 0) {
    throw new Error(
      'Could not parse the disposable workflow: ' +
        document.errors.map((error) => error.message).join('; '),
    );
  }

  const schedule = document.getIn(['on', 'schedule'], true);
  if (
    !isSeq(schedule) ||
    schedule.items.length !== 1 ||
    !isMap(schedule.items[0])
  ) {
    throw new Error(
      'Could not find one schedule entry in the disposable workflow.',
    );
  }

  const scheduleItem = schedule.items[0];
  scheduleItem.set('cron', cron);
  scheduleItem.set('timezone', timezone);

  const normalized = document.toString();
  const verification = parseDocument(normalized, { version: '1.2' });
  if (
    verification.errors.length > 0 ||
    verification.getIn(['on', 'schedule', 0, 'cron']) !== cron ||
    verification.getIn(['on', 'schedule', 0, 'timezone']) !== timezone
  ) {
    throw new Error('Could not normalize the disposable workflow schedule.');
  }
  return normalized;
};
