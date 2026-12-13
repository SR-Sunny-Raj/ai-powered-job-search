import { expect, it, vi } from 'vitest';
import { workdayJobProvider } from './workday';

vi.mock('server-only', () => ({}));

it(
  'live probes the previously rate-limited Adobe Workday portal',
  async () => {
    const result = await workdayJobProvider.fetchJobs({
      providerKey: 'adobe|wd5|external_experienced',
      companyName: 'Adobe',
      signal: AbortSignal.timeout(45_000),
    });

    expect(result.jobs.length).toBeGreaterThan(0);
  },
  60_000,
);
