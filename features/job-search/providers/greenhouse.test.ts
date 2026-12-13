import { afterEach, describe, expect, it, vi } from 'vitest';
import { greenhouseJobProvider } from './greenhouse';

vi.mock('server-only', () => ({}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('greenhouseJobProvider', () => {
  it('recognizes India country abbreviations and city aliases', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            jobs: [
              {
                id: 1,
                title: 'Platform Engineer',
                updated_at: '2026-12-13T00:00:00.000Z',
                absolute_url:
                  'https://job-boards.greenhouse.io/example/jobs/1',
                location: {
                  name: 'Bangalore, IND',
                },
              },
            ],
          }),
          {
            headers: {
              'Content-Type': 'application/json',
            },
          },
        ),
      ),
    );

    const result = await greenhouseJobProvider.fetchJobs({
      providerKey: 'example',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result.jobs).toEqual([
      expect.objectContaining({
        countryCode: 'IN',
        cities: ['Bengaluru'],
        locationText: 'Bangalore, IND',
      }),
    ]);
  });
});
