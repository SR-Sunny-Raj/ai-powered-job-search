import { afterEach, describe, expect, it, vi } from 'vitest';

const { runBackgroundJobDiscoveryMock } = vi.hoisted(() => ({
  runBackgroundJobDiscoveryMock: vi.fn(),
}));

vi.mock(
  '@/features/job-search/server/run-background-job-discovery',
  () => ({
    runBackgroundJobDiscovery: runBackgroundJobDiscoveryMock,
  }),
);

import { GET } from './route';

afterEach(() => {
  delete process.env.CRON_SECRET;
  runBackgroundJobDiscoveryMock.mockReset();
});

describe('job discovery cron route', () => {
  it('rejects requests when the cron secret is not configured', async () => {
    const response = await GET(
      new Request('http://localhost/api/cron/job-discovery'),
    );

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      message: 'Background job discovery is not configured.',
    });
    expect(runBackgroundJobDiscoveryMock).not.toHaveBeenCalled();
  });

  it('rejects an invalid bearer token', async () => {
    process.env.CRON_SECRET = 'configured-secret';

    const response = await GET(
      new Request('http://localhost/api/cron/job-discovery', {
        headers: {
          Authorization: 'Bearer wrong-secret',
        },
      }),
    );

    expect(response.status).toBe(401);
    expect(runBackgroundJobDiscoveryMock).not.toHaveBeenCalled();
  });

  it('runs discovery for the configured bearer token', async () => {
    process.env.CRON_SECRET = 'configured-secret';
    const result = {
      discoveredPortalCount: 1,
      failedPortalCount: 0,
      fetchedJobCount: 111,
      currentMatchCount: 2,
      newMatchCount: 2,
      emailCount: 1,
      emailFailureCount: 0,
      failures: [],
    };

    runBackgroundJobDiscoveryMock.mockResolvedValue(result);

    const response = await GET(
      new Request('http://localhost/api/cron/job-discovery', {
        headers: {
          Authorization: 'Bearer configured-secret',
        },
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      message: 'Background job discovery completed.',
      result,
    });
    expect(runBackgroundJobDiscoveryMock).toHaveBeenCalledOnce();
  });
});
