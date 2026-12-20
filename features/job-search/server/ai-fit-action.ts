'use server';

import { headers } from 'next/headers';
import { generateAiJson } from '@/lib/ai/client';
import { auth } from '@/lib/auth/auth';
import { prisma } from '@/lib/db/prisma';

export type JobFitAnalysisResult =
  | {
      ok: true;
      summary: string;
      strengths: string[];
      gaps: string[];
      source: 'ai' | 'heuristic';
    }
  | {
      ok: false;
      message: string;
    };

function normalizeBulletList(values: unknown, maxItems: number): string[] {
  if (!Array.isArray(values)) {
    return [];
  }

  return values
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= 160)
    .slice(0, maxItems);
}

function buildHeuristicFitAnalysis({
  jobTitle,
  companyName,
  descriptionText,
  jobSkills,
  preferredTitles,
  preferredSkills,
  preferredKeywords,
}: {
  jobTitle: string;
  companyName: string;
  descriptionText: string | null;
  jobSkills: string[];
  preferredTitles: string[];
  preferredSkills: string[];
  preferredKeywords: string[];
}): Omit<Extract<JobFitAnalysisResult, { ok: true }>, 'ok'> {
  const haystack = `${jobTitle} ${descriptionText ?? ''} ${jobSkills.join(' ')}`.toLocaleLowerCase();
  const userTerms = [...new Set([...preferredSkills, ...preferredKeywords])];

  const matchedTerms = userTerms.filter((term) =>
    haystack.includes(term.toLocaleLowerCase()),
  );
  const missingTerms = userTerms.filter(
    (term) => !haystack.includes(term.toLocaleLowerCase()),
  );
  const titleMatched = preferredTitles.some((title) =>
    jobTitle.toLocaleLowerCase().includes(title.toLocaleLowerCase()),
  );

  const strengths: string[] = [];
  if (titleMatched) {
    strengths.push(`Role title "${jobTitle}" aligns with your target roles.`);
  }
  if (matchedTerms.length > 0) {
    strengths.push(
      `Matches your skills/keywords: ${matchedTerms.slice(0, 5).join(', ')}.`,
    );
  }
  if (strengths.length === 0) {
    strengths.push(`Relevant opportunity at ${companyName} for ${jobTitle}.`);
  }

  const gaps: string[] = [];
  if (missingTerms.length > 0) {
    gaps.push(
      `Not explicitly mentioned in posting: ${missingTerms.slice(0, 4).join(', ')}.`,
    );
  } else if (jobSkills.length > 0) {
    const extraJobSkills = jobSkills.filter(
      (skill) =>
        !userTerms.some(
          (term) => term.toLocaleLowerCase() === skill.toLocaleLowerCase(),
        ),
    );
    if (extraJobSkills.length > 0) {
      gaps.push(
        `Posting also highlights: ${extraJobSkills.slice(0, 4).join(', ')}.`,
      );
    }
  }

  const summary =
    matchedTerms.length > 0
      ? `${jobTitle} at ${companyName} aligns on ${matchedTerms.length} of your preferred skills/keywords${titleMatched ? ' and matches your target role' : ''}.`
      : `${jobTitle} at ${companyName} has partial alignment with your saved preferences—review the full posting for exact stack details.`;

  return {
    summary,
    strengths,
    gaps,
    source: 'heuristic',
  };
}

const FIT_CACHE_TTL_MS = 15 * 60 * 1000;
const FIT_CACHE_MAX_SIZE = 200;
const fitAnalysisCache = new Map<
  string,
  { expiresAt: number; result: Extract<JobFitAnalysisResult, { ok: true }> }
>();

function getCachedFitAnalysis(cacheKey: string) {
  const entry = fitAnalysisCache.get(cacheKey);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    fitAnalysisCache.delete(cacheKey);
    return null;
  }
  return entry.result;
}

function setCachedFitAnalysis(
  cacheKey: string,
  result: Extract<JobFitAnalysisResult, { ok: true }>,
) {
  if (fitAnalysisCache.size >= FIT_CACHE_MAX_SIZE) {
    const oldestKey = fitAnalysisCache.keys().next().value;
    if (oldestKey) {
      fitAnalysisCache.delete(oldestKey);
    }
  }
  fitAnalysisCache.set(cacheKey, {
    expiresAt: Date.now() + FIT_CACHE_TTL_MS,
    result,
  });
}

export async function analyzeJobFit(
  jobId: string,
): Promise<JobFitAnalysisResult> {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user.emailVerified) {
    return {
      ok: false,
      message: 'Log in with a verified account to run AI job-fit analysis.',
    };
  }

  const normalizedJobId = jobId.trim();
  if (!normalizedJobId) {
    return {
      ok: false,
      message: 'Invalid job ID.',
    };
  }

  const cacheKey = `${session.user.id}:${normalizedJobId}`;
  const cached = getCachedFitAnalysis(cacheKey);
  if (cached) {
    return cached;
  }

  const [job, preference] = await Promise.all([
    prisma.jobPosting.findUnique({
      where: { id: normalizedJobId },
      select: {
        title: true,
        companyName: true,
        descriptionText: true,
        skills: true,
        workMode: true,
        employmentType: true,
        seniorityLevel: true,
        minExperienceYears: true,
        maxExperienceYears: true,
      },
    }),
    prisma.jobPreference.findUnique({
      where: { userId: session.user.id },
      select: {
        jobTitles: true,
        keywords: true,
        skills: true,
        workModes: true,
        minExperienceYears: true,
        maxExperienceYears: true,
      },
    }),
  ]);

  if (!job) {
    return {
      ok: false,
      message: 'This job posting could not be found.',
    };
  }

  const aiResult = await generateAiJson<{
    summary?: unknown;
    strengths?: unknown;
    gaps?: unknown;
  }>({
    preferGroq: true,
    timeoutMs: 8_000,
    skipModelDiscovery: true,
    systemPrompt:
      'You are a concise career-fit assistant. Compare a candidate job preference profile against a job posting and return JSON with keys: summary (1-2 crisp sentences), strengths (array of up to 3 short bullet strings), gaps (array of up to 3 short bullet strings).',
    userPrompt: JSON.stringify({
      candidatePreferences: preference ?? {},
      jobPosting: {
        title: job.title,
        companyName: job.companyName,
        workMode: job.workMode,
        employmentType: job.employmentType,
        seniorityLevel: job.seniorityLevel,
        minExperienceYears: job.minExperienceYears,
        maxExperienceYears: job.maxExperienceYears,
        skills: job.skills,
        descriptionExcerpt: (job.descriptionText ?? '').slice(0, 2_000),
      },
    }),
  });

  if (
    aiResult &&
    typeof aiResult.data.summary === 'string' &&
    aiResult.data.summary.trim()
  ) {
    const result: Extract<JobFitAnalysisResult, { ok: true }> = {
      ok: true,
      summary: aiResult.data.summary.trim(),
      strengths: normalizeBulletList(aiResult.data.strengths, 3),
      gaps: normalizeBulletList(aiResult.data.gaps, 3),
      source: 'ai',
    };
    setCachedFitAnalysis(cacheKey, result);
    return result;
  }

  const fallback = buildHeuristicFitAnalysis({
    jobTitle: job.title,
    companyName: job.companyName,
    descriptionText: job.descriptionText,
    jobSkills: job.skills,
    preferredTitles: preference?.jobTitles ?? [],
    preferredSkills: preference?.skills ?? [],
    preferredKeywords: preference?.keywords ?? [],
  });

  return {
    ok: true,
    ...fallback,
  };
}
