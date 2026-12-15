import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkMode } from '../../../app/generated/prisma/enums';
import { eightfoldJobProvider } from './eightfold';

vi.mock('server-only', () => ({}));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

function searchResponse({
  count,
  id,
}: {
  count: number;
  id: number;
}) {
  return {
    status: 200,
    error: {
      message: '',
      body: '',
    },
    data: {
      count,
      positions: [
        {
          id,
          name: 'Software Engineer',
          locations: ['India, Karnataka, Bangalore'],
          standardizedLocations: ['Bengaluru, KA, IN'],
          postedTs: 1_796_083_200,
          department: 'Engineering',
          workLocationOption: 'onsite',
          positionUrl: `/careers/job/${id}`,
        },
      ],
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('eightfoldJobProvider', () => {
  it('normalizes Microsoft India positions', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(
        searchResponse({
          count: 1,
          id: 123,
        }),
      ),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await eightfoldJobProvider.fetchJobs({
      providerKey: 'microsoft.com',
      companyName: 'Microsoft',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      snapshotType: 'FULL',
      jobs: [
        expect.objectContaining({
          sourceJobId: '123',
          title: 'Software Engineer',
          companyName: 'Microsoft',
          department: 'Engineering',
          locationText: 'India, Karnataka, Bangalore',
          countryCode: 'IN',
          cities: ['Bengaluru'],
          workMode: WorkMode.ONSITE,
          applicationUrl:
            'https://apply.careers.microsoft.com/careers/job/123',
        }),
      ],
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      'location=India',
    );
  });

  it(
    'fetches remaining pages sequentially and caps partial snapshots',
    async () => {
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          jsonResponse(searchResponse({ count: 505, id: 0 })),
        );

      for (let start = 10; start < 500; start += 10) {
        fetchMock.mockResolvedValueOnce(
          jsonResponse(searchResponse({ count: 505, id: start })),
        );
      }

      vi.stubGlobal('fetch', fetchMock);

      const result = await eightfoldJobProvider.fetchJobs({
        providerKey: 'microsoft.com',
        companyName: 'Microsoft',
        signal: new AbortController().signal,
      });

      expect(result.jobs).toHaveLength(50);
      expect(result.snapshotType).toBe('PARTIAL');
      expect(fetchMock).toHaveBeenCalledTimes(50);
    },
    15_000,
  );

  it('supports generic Eightfold tenant configurations', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(searchResponse({ count: 1, id: 456 })),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await eightfoldJobProvider.fetchJobs({
      providerKey: 'qualcomm.eightfold.ai|qualcomm.com',
      companyName: 'Qualcomm',
      signal: new AbortController().signal,
    });

    expect(
      String(fetchMock.mock.calls[0]?.[0]).startsWith(
        'https://qualcomm.eightfold.ai/api/pcsx/search?',
      ),
    ).toBe(true);
    expect(result.jobs[0]?.applicationUrl).toBe(
      'https://qualcomm.eightfold.ai/careers/job/456',
    );
  });

  it('supports the trusted Vodafone custom host', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse(searchResponse({ count: 1, id: 789 })),
    );

    vi.stubGlobal('fetch', fetchMock);

    await eightfoldJobProvider.fetchJobs({
      providerKey: 'jobs.vodafone.com|vodafone.com',
      companyName: 'Vodafone',
      signal: new AbortController().signal,
    });

    expect(
      String(fetchMock.mock.calls[0]?.[0]).startsWith(
        'https://jobs.vodafone.com/api/pcsx/search?',
      ),
    ).toBe(true);
  });

  it('preserves first-page jobs when a later sequential page fails', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(searchResponse({ count: 20, id: 101 })),
      )
      .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }));

    vi.stubGlobal('fetch', fetchMock);

    const result = await eightfoldJobProvider.fetchJobs({
      providerKey: 'microsoft.com',
      companyName: 'Microsoft',
      signal: new AbortController().signal,
    });

    expect(result.snapshotType).toBe('PARTIAL');
    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]?.sourceJobId).toBe('101');
  });
});
