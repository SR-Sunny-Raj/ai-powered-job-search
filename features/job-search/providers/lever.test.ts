import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EmploymentType,
  WorkMode,
} from '../../../app/generated/prisma/enums';
import { leverJobProvider } from './lever';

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

describe('leverJobProvider', () => {
  it('normalizes Lever postings with descriptions and structured fields', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse([
        {
          id: 'job-1',
          text: 'Backend Engineer',
          country: 'IN',
          workplaceType: 'hybrid',
          createdAt: 1_796_083_200_000,
          descriptionPlain: 'Build reliable services.',
          hostedUrl: 'https://jobs.lever.co/example/job-1',
          categories: {
            commitment: 'Full time',
            department: 'Engineering',
            location: 'Bengaluru',
            team: 'Platform',
            allLocations: ['Bengaluru'],
          },
          lists: [
            {
              text: 'Requirements',
              content: '<ul><li>Node.js</li></ul>',
            },
          ],
        },
      ]),
    );

    vi.stubGlobal('fetch', fetchMock);

    const result = await leverJobProvider.fetchJobs({
      providerKey: 'example',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result.snapshotType).toBe('FULL');
    expect(result.jobs).toEqual([
      expect.objectContaining({
        sourceJobId: 'job-1',
        title: 'Backend Engineer',
        companyName: 'Example',
        department: 'Engineering',
        descriptionText:
          'Build reliable services.\n\nRequirements\n\nNode.js',
        locationText: 'Bengaluru',
        countryCode: 'IN',
        cities: ['Bengaluru'],
        workMode: WorkMode.HYBRID,
        employmentType: EmploymentType.FULL_TIME,
        applicationUrl: 'https://jobs.lever.co/example/job-1',
      }),
    ]);
  });

  it('rejects invalid company slugs before fetching', async () => {
    const fetchMock = vi.fn<typeof fetch>();

    vi.stubGlobal('fetch', fetchMock);

    await expect(
      leverJobProvider.fetchJobs({
        providerKey: 'invalid/company',
        companyName: 'Example',
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({
      code: 'INVALID_CONFIGURATION',
      retryable: false,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
