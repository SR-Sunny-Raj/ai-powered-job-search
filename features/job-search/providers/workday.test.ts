import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmploymentType } from '../../../app/generated/prisma/enums';
import { workdayJobProvider } from './workday';

vi.mock('server-only', () => ({}));

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('workdayJobProvider', () => {
  it('normalizes India search results and enriches selected details', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          total: 1,
          jobPostings: [
            {
              title: 'Software Engineer',
              externalPath: '/job/Software-Engineer_R123',
              locationsText: 'Bengaluru',
              bulletFields: ['Full time'],
            },
          ],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          jobPostingInfo: {
            jobDescription:
              '<p>Build <strong>distributed systems</strong>.</p>',
            location: 'Bengaluru',
            startDate: '2026-12-01',
          },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const fetched = await workdayJobProvider.fetchJobs({
      providerKey: 'example|wd5|External',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(fetched).toEqual({
      snapshotType: 'FULL',
      jobs: [
        expect.objectContaining({
          sourceJobId: '/job/Software-Engineer_R123',
          title: 'Software Engineer',
          countryCode: 'IN',
          employmentType: EmploymentType.FULL_TIME,
          applicationUrl:
            'https://example.wd5.myworkdayjobs.com/External/job/Software-Engineer_R123',
          descriptionText: null,
        }),
      ],
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://example.wd5.myworkdayjobs.com/wday/cxs/example/External/jobs',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          appliedFacets: {},
          limit: 20,
          offset: 0,
          searchText: 'India',
        }),
      }),
    );

    const enriched = await workdayJobProvider.enrichJobs?.({
      providerKey: 'example|wd5|External',
      companyName: 'Example',
      signal: new AbortController().signal,
      jobs: fetched.jobs,
    });

    expect(enriched?.[0]).toEqual(
      expect.objectContaining({
        descriptionText: 'Build distributed systems .',
        locationText: 'Bengaluru',
        publishedAt: new Date('2026-12-01'),
      }),
    );
  });

  it(
    'returns a partial snapshot when the defensive cap is reached',
    async () => {
      const fetchMock = vi.fn<typeof fetch>();

      for (let page = 0; page < 25; page += 1) {
        fetchMock.mockResolvedValueOnce(
          jsonResponse({
            total: page === 0 ? 550 : 0,
            jobPostings: Array.from({ length: 20 }, (_, index) => ({
              title: `Role ${page}-${index}`,
              externalPath: `/job/Role-${page}-${index}`,
              locationsText: 'India',
              bulletFields: [],
            })),
          }),
        );
      }

      vi.stubGlobal('fetch', fetchMock);

      const result = await workdayJobProvider.fetchJobs({
        providerKey: 'example|wd5|External',
        companyName: 'Example',
        signal: new AbortController().signal,
      });

      expect(result.jobs).toHaveLength(500);
      expect(result.snapshotType).toBe('PARTIAL');
      expect(fetchMock).toHaveBeenCalledTimes(25);
    },
    15_000,
  );

  it('retries a rate-limited Workday request before failing the portal', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 429,
          headers: {
            'Retry-After': '0',
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response('<html></html>', {
          status: 200,
          headers: {
            'Content-Type': 'text/html',
            'Set-Cookie': 'PLAY_SESSION=test-session; Path=/; Secure',
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          total: 1,
          jobPostings: [
            {
              title: 'Retry Success',
              externalPath: '/job/Retry-Success_R1',
              locationsText: 'India',
              bulletFields: [],
            },
          ],
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await workdayJobProvider.fetchJobs({
      providerKey: 'example|wd5|External',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Cookie: 'PLAY_SESSION=test-session',
        }),
      }),
    );
    expect(result.jobs).toEqual([
      expect.objectContaining({
        title: 'Retry Success',
      }),
    ]);
  });

  it('retries with unfiltered searchText when India returns zero jobs', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse({
          total: 0,
          jobPostings: [],
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          total: 1,
          jobPostings: [
            {
              title: 'Unfiltered Job',
              externalPath: '/job/Unfiltered_R1',
              locationsText: 'Bengaluru',
              bulletFields: [],
            },
          ],
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await workdayJobProvider.fetchJobs({
      providerKey: 'example|wd5|External',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.jobs).toEqual([
      expect.objectContaining({
        title: 'Unfiltered Job',
      }),
    ]);
  });

  it('keeps list-level jobs when detail enrichment fails for a single job', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Not found', { status: 404 }));

    vi.stubGlobal('fetch', fetchMock);

    const baseJob = {
      sourceJobId: '/job/Broken_R1',
      title: 'Backend Engineer',
      companyName: 'Example',
      department: null,
      descriptionText: null,
      locationText: 'Bengaluru, India',
      countryCode: 'IN',
      cities: ['Bengaluru'],
      workMode: null,
      employmentType: null,
      seniorityLevel: null,
      minExperienceYears: null,
      maxExperienceYears: null,
      skills: [],
      applicationUrl: 'https://example.wd5.myworkdayjobs.com/External/job/Broken_R1',
      publishedAt: null,
    };

    const enriched = await workdayJobProvider.enrichJobs!({
      providerKey: 'example|wd5|External',
      companyName: 'Example',
      jobs: [baseJob],
      signal: new AbortController().signal,
    });

    expect(enriched).toEqual([baseJob]);
  });
});
