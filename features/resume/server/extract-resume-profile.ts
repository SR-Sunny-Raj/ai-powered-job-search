import 'server-only';

import { inflateSync } from 'node:zlib';
import { get } from '@vercel/blob';
import { generateAiJson } from '@/lib/ai/client';

export type ExtractedResumeProfile = {
  jobTitles: string[];
  skills: string[];
  keywords: string[];
  minExperienceYears: number | null;
  source: 'ai' | 'fallback';
  aiError?: string;
};

const COMMON_ROLE_TITLES = [
  'Software Engineer',
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Developer',
  'React Developer',
  'Next.js Developer',
  'Node.js Developer',
  'DevOps Engineer',
  'Cloud Engineer',
  'Data Engineer',
  'Data Scientist',
  'Machine Learning Engineer',
  'Product Manager',
  'QA Engineer',
  'UI/UX Designer',
  'Mobile Developer',
] as const;

const COMMON_SKILLS = [
  'TypeScript',
  'JavaScript',
  'React',
  'Next.js',
  'Node.js',
  'Python',
  'Java',
  'Go',
  'PostgreSQL',
  'Prisma',
  'MongoDB',
  'Redis',
  'Docker',
  'Kubernetes',
  'AWS',
  'Azure',
  'GCP',
  'GraphQL',
  'REST API',
  'Tailwind CSS',
  'Git',
  'CI/CD',
  'SQL',
  'HTML',
  'CSS',
] as const;

const COMMON_KEYWORDS = [
  'Full Stack',
  'Frontend',
  'Backend',
  'Web Development',
  'Mobile Development',
  'REST API',
  'Microservices',
  'System Design',
  'Database Design',
  'Cloud Architecture',
  'DevOps',
  'CI/CD',
  'SaaS',
  'Agile',
  'Testing',
  'Performance Optimization',
  'Authentication',
  'Responsive Design',
  'Machine Learning',
  'Data Engineering',
] as const;

function normalizeStringList(values: unknown, maxItems: number): string[] {
  if (!Array.isArray(values)) {
    return [];
  }

  const seen = new Set<string>();
  const output: string[] = [];

  for (const item of values) {
    if (typeof item !== 'string') {
      continue;
    }

    const trimmed = item.trim();
    if (!trimmed || trimmed.length > 60) {
      continue;
    }

    const key = trimmed.toLocaleLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    output.push(trimmed);

    if (output.length >= maxItems) {
      break;
    }
  }

  return output;
}

function extractPdfTextFromStreams(buffer: Buffer): string {
  const latin1 = buffer.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  const chunks: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = streamRegex.exec(latin1)) !== null) {
    const rawStream = Buffer.from(match[1], 'latin1');
    let decodedText = '';

    try {
      decodedText = inflateSync(rawStream).toString('latin1');
    } catch {
      decodedText = rawStream.toString('latin1');
    }

    const literalMatches = decodedText.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
    if (literalMatches) {
      for (const literal of literalMatches) {
        const inner = literal
          .slice(1, -1)
          .replace(/\\([()\\])/g, '$1')
          .replace(/\\[nrtbf]/g, ' ');
        chunks.push(inner);
      }
    }
  }

  return chunks.join(' ');
}

function extractReadableTextFallback(
  buffer: Buffer,
  contentType: string,
): string {
  if (contentType === 'application/pdf') {
    const pdfText = extractPdfTextFromStreams(buffer);
    if (pdfText.trim().length > 40) {
      return pdfText.replace(/[^\x20-\x7E\n]+/g, ' ').replace(/\s+/g, ' ');
    }
  }

  const utf8Text = buffer.toString('utf8');
  const xmlText = utf8Text.replace(/<[^>]+>/g, ' ');
  return xmlText.replace(/[^\x20-\x7E\n]+/g, ' ').replace(/\s+/g, ' ');
}

function extractWithHeuristics(text: string): ExtractedResumeProfile {
  const lower = text.toLocaleLowerCase();

  const jobTitles = COMMON_ROLE_TITLES.filter((title) =>
    lower.includes(title.toLocaleLowerCase()),
  ).slice(0, 5);

  const skills = COMMON_SKILLS.filter((skill) =>
    lower.includes(skill.toLocaleLowerCase()),
  ).slice(0, 12);

  const skillSet = new Set(skills.map((skill) => skill.toLocaleLowerCase()));
  const keywords = COMMON_KEYWORDS.filter(
    (keyword) =>
      lower.includes(keyword.toLocaleLowerCase()) &&
      !skillSet.has(keyword.toLocaleLowerCase()),
  ).slice(0, 8);

  const experienceMatch = lower.match(/(\d{1,2})\+?\s+years?\s+of\s+experience/);
  const parsedYears = experienceMatch ? Number(experienceMatch[1]) : null;
  const minExperienceYears =
    parsedYears !== null && Number.isInteger(parsedYears) && parsedYears <= 40
      ? parsedYears
      : null;

  return {
    jobTitles: jobTitles.length > 0 ? jobTitles : ['Software Engineer'],
    skills,
    keywords,
    minExperienceYears,
    source: 'fallback',
  };
}

export async function extractResumeProfile({
  pathname,
  contentType,
}: {
  pathname: string;
  contentType: string;
}): Promise<ExtractedResumeProfile> {
  const blobResult = await get(pathname, {
    access: 'private',
    useCache: false,
  });

  if (!blobResult || blobResult.statusCode !== 200) {
    throw new Error('Could not read your uploaded resume file.');
  }

  const isPdf =
    contentType.toLocaleLowerCase().includes('pdf') ||
    pathname.toLocaleLowerCase().endsWith('.pdf');
  const arrayBuffer = await new Response(blobResult.stream).arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const readableText = extractReadableTextFallback(
    buffer,
    isPdf ? 'application/pdf' : contentType,
  );

  let aiError: string | undefined;

  const aiResult = await generateAiJson<{
    jobTitles?: unknown;
    skills?: unknown;
    keywords?: unknown;
    minExperienceYears?: unknown;
  }>({
    systemPrompt:
      'You are an expert resume parser for a job search platform. Extract structured job-search preferences as strict JSON with keys: "jobTitles" (array of 1 to 5 target role titles matching the candidate, e.g. "Full Stack Developer"), "skills" (array of up to 12 specific technical tools, languages, and frameworks from the resume), "keywords" (array of up to 8 domain, architecture, methodology, or focus keywords from the resume such as "Microservices", "SaaS", "RESTful APIs", "System Design", "Agile" — do NOT duplicate items already in "skills"), and "minExperienceYears" (integer 0-40 or null).',
    userPrompt: isPdf
      ? 'Parse the attached PDF resume and return the JSON object.'
      : `Parse this resume text and return the JSON object:\n\n${readableText.slice(0, 12_000)}`,
    ...(isPdf
      ? {
          file: {
            mimeType: 'application/pdf',
            base64Data: buffer.toString('base64'),
          },
        }
      : {}),
    onError: (message) => {
      aiError = message;
    },
  });

  if (aiResult) {
    const jobTitles = normalizeStringList(aiResult.data.jobTitles, 5);
    const skills = normalizeStringList(aiResult.data.skills, 12);
    const keywords = normalizeStringList(aiResult.data.keywords, 8);
    const rawExp = aiResult.data.minExperienceYears;
    const minExperienceYears =
      typeof rawExp === 'number' &&
      Number.isInteger(rawExp) &&
      rawExp >= 0 &&
      rawExp <= 40
        ? rawExp
        : null;

    if (jobTitles.length > 0 || skills.length > 0) {
      return {
        jobTitles,
        skills,
        keywords,
        minExperienceYears,
        source: 'ai',
      };
    }
  }

  return {
    ...extractWithHeuristics(readableText),
    ...(aiError ? { aiError } : {}),
  };
}
