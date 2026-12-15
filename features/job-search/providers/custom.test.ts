import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmploymentType } from '../../../app/generated/prisma/enums';
import { customJobProvider } from './custom';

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

describe('customJobProvider', () => {
  it('normalizes the official Amazon India feed', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      jsonResponse({
        hits: 1,
        jobs: [
          {
            id_icims: '12345',
            title: 'Applied Scientist',
            job_path: '/en/jobs/12345/applied-scientist',
            country_code: 'IND',
            city: 'Gurugram',
            normalized_location: 'Gurugram, Haryana, IND',
            job_category: 'Applied Science',
            description: '<p>Build machine-learning systems.</p>',
            basic_qualifications: '<p>Python</p>',
            preferred_qualifications: null,
            job_schedule_type: 'full-time',
            posted_date: 'December 1, 2026',
          },
        ],
      }),
    );

    vi.stubGlobal(
      'fetch',
      fetchMock,
    );

    const result = await customJobProvider.fetchJobs({
      providerKey: 'amazon-india',
      companyName: 'Amazon',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      snapshotType: 'FULL',
      jobs: [
        expect.objectContaining({
          sourceJobId: '12345',
          title: 'Applied Scientist',
          countryCode: 'IN',
          cities: ['Gurugram'],
          employmentType: EmploymentType.FULL_TIME,
          applicationUrl:
            'https://www.amazon.jobs/en/jobs/12345/applied-scientist',
        }),
      ],
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.amazon.jobs/en/search.json?country=IND&result_limit=100',
      expect.any(Object),
    );
  });

  it('keeps only India roles from the official Atlassian feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse([
          {
            id: 1,
            title: 'India Engineer',
            locations: ['Bengaluru, India'],
            category: 'Engineering',
            overview: '<p>Build products.</p>',
            responsibilities: null,
            qualifications: '<p>TypeScript</p>',
            portalJobPost: {
              portalUrl:
                'https://careers-apac-atlassian.icims.com/jobs/1/job',
              updatedDate: '2026-12-01',
            },
          },
          {
            id: 2,
            title: 'Manila Engineer',
            locations: ['Manila, Philippines'],
            category: 'Engineering',
            portalJobPost: {
              portalUrl:
                'https://careers-apac-atlassian.icims.com/jobs/2/job',
              updatedDate: '2026-12-01',
            },
          },
        ]),
      ),
    );

    const result = await customJobProvider.fetchJobs({
      providerKey: 'atlassian-india',
      companyName: 'Atlassian',
      signal: new AbortController().signal,
    });

    expect(result.jobs).toHaveLength(1);
    expect(result.jobs[0]).toEqual(
      expect.objectContaining({
        sourceJobId: '1',
        title: 'India Engineer',
        countryCode: 'IN',
        descriptionText: 'Build products.\n\nTypeScript',
      }),
    );
  });

  it('normalizes the Cognizant XML feed and prioritizes India jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          `<?xml version="1.0" encoding="utf-8"?>
          <source>
            <job>
              <title>US Architect</title>
              <date>Mon, 14 Dec 2026 19:23:59 GMT</date>
              <requisitionid>00070241901</requisitionid>
              <url>https://careers.cognizant.com/india-en/jobs/00070241901/us-architect/</url>
              <city>Richmond</city>
              <country>United States</country>
            </job>
            <job>
              <title>Java Developer</title>
              <date>Mon, 14 Dec 2026 19:23:59 GMT</date>
              <requisitionid>00070241902</requisitionid>
              <url>https://careers.cognizant.com/india-en/jobs/00070241902/java-developer/</url>
              <city>Chennai</city>
              <country>India</country>
              <category>Technology</category>
            </job>
          </source>`,
          { status: 200, headers: { 'content-type': 'application/xml' } },
        ),
      ),
    );

    const result = await customJobProvider.fetchJobs({
      providerKey: 'cognizant-india',
      companyName: 'Cognizant',
      signal: new AbortController().signal,
    });

    expect(result.jobs).toHaveLength(2);
    expect(result.jobs[0]).toEqual(
      expect.objectContaining({
        sourceJobId: '00070241902',
        title: 'Java Developer',
        countryCode: 'IN',
        cities: ['Chennai'],
      }),
    );
  });
});
