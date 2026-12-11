import { isIP } from 'node:net';

type CareerUrlResult =
  | { ok: true; canonicalUrl: string }
  | { ok: false; error: string };

export function normalizeCareerUrl(input: string): CareerUrlResult {
  const value = input.trim();

  if (!URL.canParse(value) || !/^https:\/\//i.test(value)) {
    return { ok: false, error: 'Enter a full HTTPS career portal URL.' };
  }

  const url = new URL(value);

  if (url.username || url.password || url.port) {
    return {
      ok: false,
      error: 'Use a career URL without credentials or a nonstandard port.',
    };
  }

  const host = url.hostname.replace(/\.$/, '');
  const ipCandidate = host.replace(/^\[|\]$/g, '');

  if (
    isIP(ipCandidate) ||
    !host.includes('.') ||
    host.endsWith('.localhost') ||
    host.endsWith('.local')
  ) {
    return {
      ok: false,
      error: 'Enter a company website, not a local or IP address.',
    };
  }

  url.hostname = host;
  return { ok: true, canonicalUrl: url.href };
}
