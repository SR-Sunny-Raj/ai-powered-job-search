type CareerUrlResult =
  | { ok: true; canonicalUrl: string }
  | { ok: false; error: string };

function isIpLiteral(host: string): boolean {
  const candidate = host.replace(/^\[|\]$/g, '');

  if (candidate.includes(':')) {
    return true;
  }

  const octets = candidate.split('.');

  return (
    octets.length === 4 &&
    octets.every((octet) => {
      if (!/^\d{1,3}$/.test(octet)) {
        return false;
      }

      const value = Number(octet);
      return value >= 0 && value <= 255;
    })
  );
}

export function normalizeCareerUrl(input: string): CareerUrlResult {
  const value = input.trim();

  if (!URL.canParse(value) || !/^https:\/\//i.test(value)) {
    return {
      ok: false,
      error: 'Enter a full HTTPS career portal URL.',
    };
  }

  const url = new URL(value);

  if (url.username || url.password || url.port) {
    return {
      ok: false,
      error: 'Use a career URL without credentials or a nonstandard port.',
    };
  }

  const host = url.hostname.replace(/\.$/, '');

  if (
    isIpLiteral(host) ||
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

  return {
    ok: true,
    canonicalUrl: url.href,
  };
}
