import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EmploymentType,
  SeniorityLevel,
  WorkMode,
} from '../../../app/generated/prisma/enums';
import { smartRecruitersJobProvider } from './smartrecruiters';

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

describe('smartRecruitersJobProvider', () => {
  it('normalizes direct fields from the complete postings list', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        offset: 0,
        limit: 100,
        totalFound: 1,
        content: [
          {
          id: 'posting-1',
          name: 'Engineering Director',
          releasedDate: '2026-12-01T10:00:00.000Z',
          location: {
            city: 'Chennai',
            country: 'in',
            fullLocation: 'Chennai, India',
            remote: false,
            hybrid: true,
          },
          department: {
            label: 'Engineering',
          },
          typeOfEmployment: {
            id: 'permanent',
            label: 'Full-time',
          },
          experienceLevel: {
            id: 'director',
            label: 'Director',
          },
          },
        ],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await smartRecruitersJobProvider.fetchJobs({
      providerKey: 'Example',
      companyName: 'Example Company',
      signal: new AbortController().signal,
    });

    expect(result.snapshotType).toBe('FULL');
    expect(result.jobs).toEqual([
      expect.objectContaining({
        sourceJobId: 'posting-1',
        title: 'Engineering Director',
        companyName: 'Example Company',
        department: 'Engineering',
        locationText: 'Chennai, India',
        countryCode: 'IN',
        cities: ['Chennai'],
        workMode: WorkMode.HYBRID,
        employmentType: EmploymentType.FULL_TIME,
        seniorityLevel: SeniorityLevel.DIRECTOR,
        applicationUrl:
          'https://jobs.smartrecruiters.com/Example/posting-1',
      }),
    ]);
    expect(result.jobs[0]?.descriptionText).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns a partial snapshot when pagination ends unexpectedly', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        offset: 0,
        limit: 100,
        totalFound: 1,
        content: [],
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await smartRecruitersJobProvider.fetchJobs({
      providerKey: 'Example',
      companyName: 'Example Company',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      jobs: [],
      snapshotType: 'PARTIAL',
    });
  });

  it('enriches selected jobs with normalized description and qualification text', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        id: 'posting-1',
        jobAd: {
          sections: {
            companyDescription: {
              text: '<p>Generic software company content.</p>',
            },
            jobDescription: {
              text: '<p>Build <strong>distributed APIs</strong>.</p>',
            },
            qualifications: {
              text: '<ul><li>Node.js</li><li>PostgreSQL</li></ul>',
            },
          },
        },
      }),
    );

    vi.stubGlobal('fetch', fetchMock);

    const jobs = [
      {
        sourceJobId: 'posting-1',
        title: 'Backend Engineer',
        companyName: 'Example Company',
        department: 'Engineering',
        descriptionText: null,
        locationText: 'Chennai, India',
        countryCode: 'IN',
        cities: ['Chennai'],
        workMode: WorkMode.HYBRID,
        employmentType: EmploymentType.FULL_TIME,
        seniorityLevel: SeniorityLevel.MID_LEVEL,
        minExperienceYears: null,
        maxExperienceYears: null,
        skills: [],
        applicationUrl:
          'https://jobs.smartrecruiters.com/Example/posting-1',
        publishedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    ];

    const result = await smartRecruitersJobProvider.enrichJobs?.({
      providerKey: 'Example',
      companyName: 'Example Company',
      signal: new AbortController().signal,
      jobs,
    });

    expect(result).toEqual([
      {
        ...jobs[0],
        descriptionText:
          'Build distributed APIs .\n\nNode.js\nPostgreSQL',
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.smartrecruiters.com/v1/companies/Example/postings/posting-1',
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
      }),
    );
  });

  it('rejects invalid company identifiers before making a request', async () => {
    const fetchMock = vi.fn<typeof fetch>();

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      smartRecruitersJobProvider.fetchJobs({
        providerKey: 'invalid/company',
        companyName: 'Example Company',
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_CONFIGURATION',
      retryable: false,
    });

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
