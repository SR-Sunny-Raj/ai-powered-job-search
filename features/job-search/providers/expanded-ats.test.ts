import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmploymentType, WorkMode } from '@/app/generated/prisma/enums';

vi.mock('server-only', () => ({}));

import { bambooHrJobProvider } from './bamboohr';
import { breezyJobProvider } from './breezy';
import { comeetJobProvider } from './comeet';
import { doverJobProvider } from './dover';
import { jazzHrJobProvider } from './jazzhr';
import { jobviteJobProvider } from './jobvite';
import { manatalJobProvider } from './manatal';
import { personioJobProvider } from './personio';
import { pinpointJobProvider } from './pinpoint';
import { ripplingJobProvider } from './rippling';

describe('expanded ATS adapters', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes Breezy HR jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              id: 'b1',
              name: 'Backend Engineer',
              url: 'https://acme.breezy.hr/p/b1-backend-engineer',
              published_date: '2026-12-01T10:00:00Z',
              department: 'Engineering',
              type: { id: 'fullTime', name: 'Full-Time' },
              location: {
                city: 'Bengaluru',
                state: 'KA',
                country: { id: 'IN', name: 'India' },
                is_remote: true,
                name: 'Bengaluru, India',
              },
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await breezyJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.snapshotType).toBe('FULL');
    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'b1',
      title: 'Backend Engineer',
      countryCode: 'IN',
      cities: ['Bengaluru'],
      workMode: WorkMode.REMOTE,
      employmentType: EmploymentType.FULL_TIME,
    });
  });

  it('normalizes Pinpoint jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [
              {
                id: 42,
                title: 'Platform Engineer',
                url: 'https://acme.pinpointhq.com/postings/42',
                workplace_type: 'hybrid',
                employment_type_text: 'Full Time',
                department: { name: 'Platform' },
                location: { name: 'Hyderabad, India', city: 'Hyderabad', country: 'India' },
                created_at: '2026-12-02T00:00:00Z',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await pinpointJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: '42',
      title: 'Platform Engineer',
      department: 'Platform',
      countryCode: 'IN',
      cities: ['Hyderabad'],
      workMode: WorkMode.HYBRID,
      employmentType: EmploymentType.FULL_TIME,
    });
  });

  it('normalizes Rippling jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              uuid: 'rip-1',
              name: 'Frontend Engineer',
              department: { label: 'Product' },
              workLocation: { label: 'Pune, India', city: 'Pune', country: 'India' },
              workplaceType: 'ONSITE',
              employmentType: 'FULL_TIME',
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await ripplingJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'rip-1',
      title: 'Frontend Engineer',
      applicationUrl: 'https://ats.rippling.com/acme/jobs/rip-1',
      countryCode: 'IN',
      cities: ['Pune'],
      workMode: WorkMode.ONSITE,
      employmentType: EmploymentType.FULL_TIME,
    });
  });

  it('normalizes Personio XML jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
          <workzag-jobs>
            <position>
              <id>9001</id>
              <name>Data Engineer</name>
              <office>Bengaluru, India</office>
              <department>Data</department>
              <employmentType>permanent</employmentType>
              <schedule>full-time</schedule>
              <createdAt>2026-12-03T08:00:00Z</createdAt>
            </position>
          </workzag-jobs>`,
          { status: 200, headers: { 'content-type': 'application/xml' } },
        ),
      ),
    );

    const result = await personioJobProvider.fetchJobs({
      providerKey: 'acme.jobs.personio.de',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: '9001',
      title: 'Data Engineer',
      countryCode: 'IN',
      cities: ['Bengaluru'],
      employmentType: EmploymentType.FULL_TIME,
      applicationUrl: 'https://acme.jobs.personio.de/job/9001',
    });
  });

  it('normalizes BambooHR jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            result: [
              {
                id: '101',
                jobOpeningName: 'QA Engineer',
                departmentLabel: 'Quality',
                employmentStatusLabel: 'Full-Time',
                isRemote: true,
                location: { city: 'Chennai', state: 'TN', country: 'India' },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await bambooHrJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: '101',
      title: 'QA Engineer',
      countryCode: 'IN',
      cities: ['Chennai'],
      workMode: WorkMode.REMOTE,
      employmentType: EmploymentType.FULL_TIME,
      applicationUrl: 'https://acme.bamboohr.com/careers/101',
    });
  });

  it('normalizes Dover jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [
              {
                id: 'dov-7',
                title: 'AI Engineer',
                locations: ['Remote, India'],
                is_remote: true,
                employment_type: 'full_time',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await doverJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'dov-7',
      title: 'AI Engineer',
      countryCode: 'IN',
      workMode: WorkMode.REMOTE,
      employmentType: EmploymentType.FULL_TIME,
      applicationUrl: 'https://app.dover.com/apply/acme/dov-7',
    });
  });

  it('normalizes JazzHR XML jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
          <jobs>
            <job>
              <id>jz-1</id>
              <title>Full Stack Developer</title>
              <department>Engineering</department>
              <city>Pune</city>
              <country>India</country>
              <type>Full Time</type>
              <url>https://acme.applytojob.com/apply/jz-1/Full-Stack-Developer</url>
            </job>
          </jobs>`,
          { status: 200, headers: { 'content-type': 'application/xml' } },
        ),
      ),
    );

    const result = await jazzHrJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'jz-1',
      title: 'Full Stack Developer',
      countryCode: 'IN',
      cities: ['Pune'],
      employmentType: EmploymentType.FULL_TIME,
      applicationUrl: 'https://acme.applytojob.com/apply/jz-1/Full-Stack-Developer',
    });
  });

  it('normalizes Jobvite JSON jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            requisitions: [
              {
                id: 'jv-10',
                title: 'DevOps Engineer',
                category: 'Cloud',
                city: 'Bengaluru',
                country: 'India',
                jobType: 'Full-Time',
                applyUrl: 'https://jobs.jobvite.com/acme/job/jv-10',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await jobviteJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'jv-10',
      title: 'DevOps Engineer',
      department: 'Cloud',
      countryCode: 'IN',
      cities: ['Bengaluru'],
      employmentType: EmploymentType.FULL_TIME,
    });
  });

  it('normalizes Manatal jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            results: [
              {
                id: 55,
                position_name: 'Cloud Architect',
                city: 'Hyderabad',
                country: 'India',
                is_remote: false,
                contract_details: 'Full-time',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await manatalJobProvider.fetchJobs({
      providerKey: 'acme',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: '55',
      title: 'Cloud Architect',
      countryCode: 'IN',
      cities: ['Hyderabad'],
      employmentType: EmploymentType.FULL_TIME,
      applicationUrl: 'https://www.careers-page.com/acme/job/55',
    });
  });

  it('normalizes Comeet jobs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              uid: 'cm-9',
              name: 'Security Engineer',
              department: 'Security',
              employment_type: 'Full-time',
              url_active_page: 'https://www.comeet.com/jobs/acme/123/security-engineer/cm-9',
              location: {
                city: 'Mumbai',
                country: 'India',
                is_remote: true,
              },
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const result = await comeetJobProvider.fetchJobs({
      providerKey: 'acme|123',
      companyName: 'Acme',
      signal: new AbortController().signal,
    });

    expect(result.jobs[0]).toMatchObject({
      sourceJobId: 'cm-9',
      title: 'Security Engineer',
      countryCode: 'IN',
      cities: ['Mumbai'],
      workMode: WorkMode.REMOTE,
      employmentType: EmploymentType.FULL_TIME,
    });
  });
});
