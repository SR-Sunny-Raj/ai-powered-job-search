import { afterEach, describe, expect, it, vi } from 'vitest';
import { oracleJobProvider } from './oracle';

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
  total,
  locations = [],
  jobs = [],
}: {
  total: number;
  locations?: Array<{ Id: number; Name: string; TotalCount: number }>;
  jobs?: unknown[];
}) {
  return {
    items: [
      {
        TotalJobsCount: total,
        locationsFacet: locations,
        requisitionList: jobs,
      },
    ],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('oracleJobProvider', () => {
  it('discovers the India facet and normalizes India requisitions', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        jsonResponse(
          searchResponse({
            total: 300,
            locations: [
              {
                Id: 123,
                Name: 'India',
                TotalCount: 1,
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          searchResponse({
            total: 1,
            jobs: [
              {
                Id: 'job-1',
                Title: 'Software Engineer',
                PostedDate: '2026-12-01',
                PrimaryLocationCountry: 'IN',
                PrimaryLocation: 'Bengaluru, India',
                WorkplaceType: 'Hybrid',
                JobSchedule: 'Full time',
                JobFunction: 'Engineering',
                ShortDescriptionStr: '<p>Build cloud services.</p>',
                ExternalResponsibilitiesStr: null,
                ExternalQualificationsStr: '<p>Java</p>',
              },
            ],
          }),
        ),
      );

    vi.stubGlobal('fetch', fetchMock);

    const result = await oracleJobProvider.fetchJobs({
      providerKey:
        'example.oraclecloud.com|CX_1|https://careers.example.com/en/sites/jobs',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      snapshotType: 'FULL',
      jobs: [
        expect.objectContaining({
          sourceJobId: 'job-1',
          title: 'Software Engineer',
          companyName: 'Example',
          department: 'Engineering',
          descriptionText: 'Build cloud services.\n\nJava',
          locationText: 'Bengaluru, India',
          countryCode: 'IN',
          applicationUrl:
            'https://careers.example.com/en/sites/jobs/job/job-1',
          publishedAt: new Date('2026-12-01'),
        }),
      ],
    });
    const secondUrl = String(fetchMock.mock.calls[1]?.[0]);

    expect(secondUrl).toContain('selectedLocationsFacet%3D123');
    expect(secondUrl).toContain('expand=requisitionList');
  });

  it('returns an empty full snapshot when no India facet exists', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse(
          searchResponse({
            total: 10,
            locations: [
              {
                Id: 456,
                Name: 'United States',
                TotalCount: 10,
              },
            ],
          }),
        ),
      ),
    );

    const result = await oracleJobProvider.fetchJobs({
      providerKey:
        'example.oraclecloud.com|CX_1|https://careers.example.com/en/sites/jobs',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      jobs: [],
      snapshotType: 'FULL',
    });
  });
});
