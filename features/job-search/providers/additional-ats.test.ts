import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EmploymentType,
  WorkMode,
} from '@/app/generated/prisma/enums';
import { ashbyJobProvider } from './ashby';
import { recruiteeJobProvider } from './recruitee';
import { teamtailorJobProvider } from './teamtailor';
import { workableJobProvider } from './workable';

vi.mock('server-only', () => ({}));

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('additional ATS providers', () => {
  it('normalizes an Ashby job board', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse({
          jobs: [
            {
              id: 'ashby-1',
              title: 'Data Engineer',
              department: 'Engineering',
              employmentType: 'FullTime',
              location: 'Bengaluru, India',
              workplaceType: 'Hybrid',
              publishedAt: '2026-12-01T10:00:00.000Z',
              applyUrl: 'https://jobs.ashbyhq.com/acme/ashby-1/apply',
              descriptionPlain: 'Build data platforms.',
              address: {
                postalAddress: {
                  addressCountry: 'IN',
                },
              },
            },
          ],
        }),
      ),
    );

    const result = await ashbyJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      snapshotType: 'FULL',
      jobs: [
        expect.objectContaining({
          sourceJobId: 'ashby-1',
          countryCode: 'IN',
          workMode: WorkMode.HYBRID,
          employmentType: EmploymentType.FULL_TIME,
        }),
      ],
    });
  });

  it('normalizes a Recruitee offer feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse({
          offers: [
            {
              id: 12,
              title: 'Support Engineer',
              department: 'Technology',
              city: 'Hyderabad',
              country_code: 'IN',
              location: 'Hyderabad, India',
              locations: [{ city: 'Hyderabad' }],
              hybrid: true,
              employment_type_code: 'fulltime',
              published_at: '2026-12-01T10:00:00.000Z',
              careers_url: 'https://acme.recruitee.com/o/support-engineer',
              careers_apply_url:
                'https://acme.recruitee.com/o/support-engineer/c/new',
              description: '<p>Support customers.</p>',
              requirements: '<p>Linux</p>',
              tags: ['Linux'],
            },
          ],
        }),
      ),
    );

    const result = await recruiteeJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toEqual(
      expect.objectContaining({
        sourceJobId: '12',
        cities: ['Hyderabad'],
        countryCode: 'IN',
        workMode: WorkMode.HYBRID,
        descriptionText: 'Support customers.\n\nLinux',
      }),
    );
  });

  it('normalizes a Workable account feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        jsonResponse({
          jobs: [
            {
              shortcode: 'ABC123',
              title: 'ML Engineer',
              employment_type: 'Full-time',
              telecommuting: true,
              department: 'AI',
              application_url:
                'https://apply.workable.com/acme/j/ABC123/apply/',
              published_on: '2026-12-01',
              country: 'India',
              city: 'Bengaluru',
              state: 'Karnataka',
              locations: [
                {
                  countryCode: 'IN',
                  city: 'Bengaluru',
                },
              ],
              description: '<p>Build ML products.</p>',
            },
          ],
        }),
      ),
    );

    const result = await workableJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toEqual(
      expect.objectContaining({
        sourceJobId: 'ABC123',
        countryCode: 'IN',
        cities: ['Bengaluru'],
        workMode: WorkMode.REMOTE,
        employmentType: EmploymentType.FULL_TIME,
      }),
    );
  });

  it('normalizes a Teamtailor RSS feed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValueOnce(
        new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
          <rss xmlns:tt="https://teamtailor.com" version="2.0">
            <channel>
              <item>
                <title>Platform Engineer</title>
                <description><![CDATA[<p>Build platforms.</p>]]></description>
                <pubDate>Mon, 01 Dec 2026 10:00:00 GMT</pubDate>
                <link>https://acme.teamtailor.com/jobs/123</link>
                <guid>123</guid>
                <remoteStatus>hybrid</remoteStatus>
                <tt:department>Engineering</tt:department>
                <tt:locations>
                  <tt:location>
                    <tt:city>Bengaluru</tt:city>
                    <tt:country>India</tt:country>
                  </tt:location>
                </tt:locations>
              </item>
            </channel>
          </rss>`,
          { headers: { 'Content-Type': 'application/rss+xml' } },
        ),
      ),
    );

    const result = await teamtailorJobProvider.fetchJobs({
      providerKey: 'acme.teamtailor.com',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toEqual(
      expect.objectContaining({
        sourceJobId: '123',
        cities: ['Bengaluru'],
        workMode: WorkMode.HYBRID,
        descriptionText: 'Build platforms.',
      }),
    );
  });
});
