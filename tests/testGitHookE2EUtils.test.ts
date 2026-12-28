import { describe, expect, it } from 'bun:test';
import { parseDocument } from 'yaml';
import { normalizeBaselineWorkflow } from '../scripts/testGitHookE2EUtils';

const getScheduleValues = (source: string) => {
  const document = parseDocument(source, { version: '1.2' });
  expect(document.errors).toHaveLength(0);
  return {
    cron: document.getIn(['on', 'schedule', 0, 'cron']),
    timezone: document.getIn(['on', 'schedule', 0, 'timezone']),
  };
};

describe('Git Hook E2E baseline workflow normalization', () => {
  it('normalizes quoted cron and timezone values', () => {
    const source = [
      'name: release',
      'on:',
      '  schedule:',
      "    - cron: '1 2 * * *'",
      "      timezone: 'UTC'",
      '',
    ].join('\n');

    expect(
      getScheduleValues(
        normalizeBaselineWorkflow(source, '0 4 * * *', 'Asia/Shanghai'),
      ),
    ).toEqual({ cron: '0 4 * * *', timezone: 'Asia/Shanghai' });
  });

  it('normalizes unquoted cron and timezone values', () => {
    const source = [
      'name: release',
      'on:',
      '  schedule:',
      '    - cron: 1 2 * * *',
      '      timezone: UTC',
      '',
    ].join('\n');

    expect(
      getScheduleValues(
        normalizeBaselineWorkflow(source, '0 4 * * *', 'Asia/Shanghai'),
      ),
    ).toEqual({ cron: '0 4 * * *', timezone: 'Asia/Shanghai' });
  });

  it('inserts timezone when the workflow has no timezone key', () => {
    const source = [
      'name: release',
      'on:',
      '  schedule:',
      "    - cron: '1 2 * * *'",
      '',
    ].join('\n');

    expect(
      getScheduleValues(
        normalizeBaselineWorkflow(source, '0 4 * * *', 'Asia/Shanghai'),
      ),
    ).toEqual({ cron: '0 4 * * *', timezone: 'Asia/Shanghai' });
  });
});
