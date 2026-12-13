import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchSafePublicText } from './safe-public-web';
import {
  probeStructuredWebPortal,
  structuredWebJobProvider,
} from './structured-web';

vi.mock('server-only', () => ({}));
vi.mock('./safe-public-web', () => ({
  fetchSafePublicText: vi.fn(),
}));

const fetchSafePublicTextMock = vi.mocked(fetchSafePublicText);

function response(url: string, body: string, contentType = 'text/html') {
  return {
    url,
    status: 200,
    contentType,
    text: body,
  };
}

function mockRobots(body = 'User-agent: *\nAllow: /') {
  fetchSafePublicTextMock.mockResolvedValueOnce(
    response('https://careers.example.com/robots.txt', body, 'text/plain'),
  );
}

beforeEach(() => {
  fetchSafePublicTextMock.mockReset();
});

describe('structuredWebJobProvider', () => {
  it('normalizes JSON-LD JobPosting data, including @graph entries', async () => {
    mockRobots();
    fetchSafePublicTextMock.mockResolvedValueOnce(
      response(
        'https://careers.example.com/jobs',
        `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'JobPosting',
              identifier: { value: 'job-1' },
              title: 'Platform Engineer',
              description: '<p>Build reliable platforms.</p>',
              datePosted: '2026-12-10',
              employmentType: 'FULL_TIME',
              jobLocationType: 'TELECOMMUTE',
              hiringOrganization: { name: 'Example' },
              jobLocation: {
                address: {
                  addressLocality: 'Bengaluru',
                  addressCountry: 'IN',
                },
              },
              url: 'https://careers.example.com/jobs/job-1',
            },
          ],
        })}</script>`,
      ),
    );

    const result = await structuredWebJobProvider.fetchJobs({
      providerKey: 'https://careers.example.com/jobs',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result).toEqual({
      snapshotType: 'PARTIAL',
      jobs: [
        expect.objectContaining({
          sourceJobId: 'job-1',
          title: 'Platform Engineer',
          countryCode: 'IN',
          cities: ['Bengaluru'],
          applicationUrl: 'https://careers.example.com/jobs/job-1',
        }),
      ],
    });
  });

  it('normalizes schema.org microdata job postings', async () => {
    mockRobots();
    fetchSafePublicTextMock.mockResolvedValueOnce(
      response(
        'https://careers.example.com/job/2',
        `<article itemscope itemtype="https://schema.org/JobPosting">
          <h1 itemprop="title">Data Engineer</h1>
          <div itemprop="description">Build data products.</div>
          <meta itemprop="datePosted" content="2026-12-09">
          <meta itemprop="employmentType" content="FULL_TIME">
          <a itemprop="url" href="/job/2">Apply</a>
          <div itemprop="jobLocation" itemscope>
            <div itemprop="address" itemscope>
              <meta itemprop="addressLocality" content="Hyderabad">
              <meta itemprop="addressCountry" content="IN">
            </div>
          </div>
        </article>`,
      ),
    );

    const result = await structuredWebJobProvider.fetchJobs({
      providerKey: 'https://careers.example.com/job/2',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result.jobs).toEqual([
      expect.objectContaining({
        title: 'Data Engineer',
        cities: ['Hyderabad'],
        applicationUrl: 'https://careers.example.com/job/2',
      }),
    ]);
  });

  it('uses public RSS job items as partial results', async () => {
    mockRobots();
    fetchSafePublicTextMock.mockResolvedValueOnce(
      response(
        'https://careers.example.com/jobs.xml',
        `<rss><channel><item>
          <guid>rss-1</guid>
          <title>Software Engineer - Pune, India</title>
          <link>https://careers.example.com/jobs/rss-1</link>
          <description>Develop applications.</description>
          <pubDate>Wed, 09 Dec 2026 10:00:00 GMT</pubDate>
        </item></channel></rss>`,
        'application/rss+xml',
      ),
    );

    const result = await structuredWebJobProvider.fetchJobs({
      providerKey: 'https://careers.example.com/jobs.xml',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result.snapshotType).toBe('PARTIAL');
    expect(result.jobs).toEqual([
      expect.objectContaining({
        sourceJobId: 'rss-1',
        title: 'Software Engineer - Pune, India',
      }),
    ]);
  });

  it('probes sitemap job pages', async () => {
    mockRobots();
    fetchSafePublicTextMock
      .mockResolvedValueOnce(
        response(
          'https://careers.example.com/jobs',
          '<html><body>Career opportunities</body></html>',
        ),
      )
      .mockResolvedValueOnce(
        response(
          'https://careers.example.com/sitemap.xml',
          `<urlset>
            <url><loc>https://careers.example.com/jobs/one</loc></url>
          </urlset>`,
          'application/xml',
        ),
      )
      .mockResolvedValueOnce(
        response(
          'https://careers.example.com/jobs/one',
          `<script type="application/ld+json">${JSON.stringify({
            '@type': 'JobPosting',
            title: 'Sitemap Engineer',
            url: 'https://careers.example.com/jobs/one',
          })}</script>`,
        ),
      );

    const result = await probeStructuredWebPortal({
      careerUrl: 'https://careers.example.com/jobs',
      companyName: 'Example',
      signal: new AbortController().signal,
    });

    expect(result).toBe(true);
  });

  it('does not crawl a robots-disallowed portal', async () => {
    mockRobots('User-agent: *\nDisallow: /');

    await expect(
      structuredWebJobProvider.fetchJobs({
        providerKey: 'https://careers.example.com/jobs',
        companyName: 'Example',
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_PROVIDER' });

    expect(fetchSafePublicTextMock).toHaveBeenCalledTimes(1);
  });

  it('does not fetch sitemap jobs on a disallowed path', async () => {
    mockRobots('User-agent: *\nDisallow: /jobs/private');
    fetchSafePublicTextMock
      .mockResolvedValueOnce(
        response(
          'https://careers.example.com/careers',
          '<html><body>Career opportunities</body></html>',
        ),
      )
      .mockResolvedValueOnce(
        response(
          'https://careers.example.com/sitemap.xml',
          `<urlset>
            <url><loc>https://careers.example.com/jobs/private/one</loc></url>
          </urlset>`,
          'application/xml',
        ),
      );

    await expect(
      structuredWebJobProvider.fetchJobs({
        providerKey: 'https://careers.example.com/careers',
        companyName: 'Example',
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_FOUND' });

    expect(fetchSafePublicTextMock).toHaveBeenCalledTimes(3);
  });

  it('rejects a page with no discoverable structured jobs', async () => {
    mockRobots();
    fetchSafePublicTextMock.mockResolvedValueOnce(
      response(
        'https://careers.example.com/jobs',
        '<html><body>No structured jobs</body></html>',
      ),
    );

    await expect(
      structuredWebJobProvider.fetchJobs({
        providerKey: 'https://careers.example.com/jobs',
        companyName: 'Example',
        signal: new AbortController().signal,
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_FOUND' });
  });
});
