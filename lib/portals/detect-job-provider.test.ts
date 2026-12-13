import { describe, expect, it } from 'vitest';
import { PortalProvider } from '@/app/generated/prisma/enums';
import { detectJobProvider } from './detect-job-provider';

describe('detectJobProvider', () => {
  it.each([
    [
      'https://job-boards.greenhouse.io/acme/jobs/123',
      'https://job-boards.greenhouse.io/acme',
      PortalProvider.GREENHOUSE,
      'acme',
    ],
    [
      'https://job-boards.eu.greenhouse.io/groww/jobs/123',
      'https://job-boards.eu.greenhouse.io/groww',
      PortalProvider.GREENHOUSE,
      'groww',
    ],
    [
      'https://jobs.lever.co/acme/123',
      'https://jobs.lever.co/acme',
      PortalProvider.LEVER,
      'acme',
    ],
    [
      'https://jobs.smartrecruiters.com/Acme/123-engineer',
      'https://careers.smartrecruiters.com/Acme',
      PortalProvider.SMARTRECRUITERS,
      'Acme',
    ],
    [
      'https://acme.wd5.myworkdayjobs.com/en-US/External/job/India/Engineer_R1',
      'https://acme.wd5.myworkdayjobs.com/External',
      PortalProvider.WORKDAY,
      'acme|wd5|External',
    ],
    [
      'https://example.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_12/job/123',
      'https://example.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_12',
      PortalProvider.ORACLE,
      'example.fa.ocs.oraclecloud.com|CX_12|https://example.fa.ocs.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_12',
    ],
    [
      'https://apply.careers.microsoft.com/careers/job/123',
      'https://apply.careers.microsoft.com/',
      PortalProvider.EIGHTFOLD,
      'microsoft.com',
    ],
    [
      'https://jobs.ashbyhq.com/thoughtworks/123',
      'https://jobs.ashbyhq.com/thoughtworks',
      PortalProvider.ASHBY,
      'thoughtworks',
    ],
    [
      'https://teleperformance.recruitee.com/o/engineer',
      'https://teleperformance.recruitee.com/',
      PortalProvider.RECRUITEE,
      'teleperformance',
    ],
    [
      'https://apply.workable.com/tiger-analytics/',
      'https://apply.workable.com/tiger-analytics/',
      PortalProvider.WORKABLE,
      'tiger-analytics',
    ],
    [
      'https://polestar.teamtailor.com/jobs/123',
      'https://polestar.teamtailor.com/',
      PortalProvider.TEAMTAILOR,
      'polestar.teamtailor.com',
    ],
    [
      'https://qualcomm.eightfold.ai/api/pcsx/search?domain=qualcomm.com&location=India',
      'https://qualcomm.eightfold.ai/',
      PortalProvider.EIGHTFOLD,
      'qualcomm.eightfold.ai|qualcomm.com',
    ],
  ])(
    'detects supported ATS URLs',
    (input, canonicalUrl, provider, providerKey) => {
      expect(detectJobProvider(input)).toEqual({
        canonicalUrl,
        provider,
        providerKey,
      });
    },
  );

  it('returns null for an unrecognized company careers page', () => {
    expect(detectJobProvider('https://example.com/careers')).toBeNull();
    expect(detectJobProvider('https://apply.workable.com/j/ABC123')).toBeNull();
  });
});
