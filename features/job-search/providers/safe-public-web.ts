import 'server-only';

import type { LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import type { LookupFunction } from 'node:net';
import { ProviderAdapterError } from './types';

const MAX_REDIRECTS = 3;

function isPrivateIpv4(address: string) {
  const octets = address.split('.').map(Number);

  if (
    octets.length !== 4 ||
    octets.some((octet) => !Number.isInteger(octet))
  ) {
    return true;
  }

  const [first, second, third] = octets;

  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 &&
      second === 0 &&
      (third === 0 || third === 2)) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    (first === 198 && second === 51 && third === 100) ||
    (first === 203 && second === 0 && third === 113) ||
    first >= 224
  );
}

export function isPrivateAddress(address: string, family: number) {
  if (family === 4) {
    return isPrivateIpv4(address);
  }

  const normalized = address.toLocaleLowerCase();

  if (normalized.startsWith('::ffff:')) {
    return isPrivateIpv4(normalized.slice(7));
  }

  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith('ff')
  );
}

async function resolvePublicAddress(hostname: string) {
  let addresses: LookupAddress[];

  try {
    addresses = await lookup(hostname, {
      all: true,
      verbatim: true,
    });
  } catch (error) {
    console.error('Structured portal DNS lookup failed:', error);
    throw new ProviderAdapterError({
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'The public career site could not be resolved.',
      retryable: true,
    });
  }

  const address = addresses.find(
    (candidate) =>
      !isPrivateAddress(candidate.address, candidate.family),
  );

  if (!address) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The career site does not resolve to a public address.',
      retryable: false,
    });
  }

  return address;
}

export type SafePublicResponse = {
  url: string;
  status: number;
  contentType: string;
  text: string;
};

export async function fetchSafePublicText({
  url,
  signal,
  maxBytes,
  allowNotFound = false,
  redirects = 0,
  originalHostname,
}: {
  url: string;
  signal: AbortSignal;
  maxBytes: number;
  allowNotFound?: boolean;
  redirects?: number;
  originalHostname?: string;
}): Promise<SafePublicResponse> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'The structured career site URL is invalid.',
      retryable: false,
    });
  }

  if (
    parsedUrl.protocol !== 'https:' ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.port
  ) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'Structured career sites must use standard HTTPS URLs.',
      retryable: false,
    });
  }

  const allowedHostname = originalHostname ?? parsedUrl.hostname;

  if (parsedUrl.hostname !== allowedHostname) {
    throw new ProviderAdapterError({
      code: 'INVALID_CONFIGURATION',
      message: 'Structured career site redirects must remain on the same host.',
      retryable: false,
    });
  }

  const resolvedAddress = await resolvePublicAddress(parsedUrl.hostname);
  const pinnedLookup: LookupFunction = (_hostname, options, callback) => {
    if (options && typeof options === 'object' && options.all) {
      (callback as unknown as (err: null, addresses: LookupAddress[]) => void)(
        null,
        [{ address: resolvedAddress.address, family: resolvedAddress.family }],
      );
      return;
    }

    callback(
      null,
      resolvedAddress.address,
      resolvedAddress.family,
    );
  };

  return new Promise<SafePublicResponse>((resolve, reject) => {
    const requestHandle = request(
      {
        protocol: 'https:',
        hostname: parsedUrl.hostname,
        path: `${parsedUrl.pathname}${parsedUrl.search}`,
        method: 'GET',
        headers: {
          Accept:
            'text/html, application/xhtml+xml, application/xml, text/xml, application/rss+xml',
          'User-Agent': 'AI-Powered-Job-Search/1.0',
        },
        lookup: pinnedLookup,
        servername: parsedUrl.hostname,
      },
      (response) => {
        const status = response.statusCode ?? 0;
        const location = response.headers.location;

        if (status >= 300 && status < 400 && location) {
          response.resume();

          if (redirects >= MAX_REDIRECTS) {
            reject(
              new ProviderAdapterError({
                code: 'UPSTREAM_UNAVAILABLE',
                message: 'The career site redirected too many times.',
                retryable: false,
                status,
              }),
            );
            return;
          }

          const redirectUrl = new URL(location, parsedUrl);

          void fetchSafePublicText({
            url: redirectUrl.toString(),
            signal,
            maxBytes,
            allowNotFound,
            redirects: redirects + 1,
            originalHostname: allowedHostname,
          }).then(resolve, reject);
          return;
        }

        if (status === 404 && allowNotFound) {
          response.resume();
          resolve({
            url: parsedUrl.toString(),
            status,
            contentType: '',
            text: '',
          });
          return;
        }

        if (status < 200 || status >= 300) {
          response.resume();
          reject(
            new ProviderAdapterError({
              code: status === 404
                ? 'PROVIDER_NOT_FOUND'
                : 'UPSTREAM_UNAVAILABLE',
              message: `The public career site returned HTTP ${status}.`,
              retryable: status >= 500 || status === 429,
              status,
            }),
          );
          return;
        }

        const declaredLength = Number(response.headers['content-length']);

        if (
          Number.isFinite(declaredLength) &&
          declaredLength > maxBytes
        ) {
          response.destroy();
          reject(
            new ProviderAdapterError({
              code: 'INVALID_RESPONSE',
              message: 'The public career site response is too large.',
              retryable: false,
              status,
            }),
          );
          return;
        }

        const chunks: Buffer[] = [];
        let receivedBytes = 0;

        response.on('data', (chunk: Buffer) => {
          receivedBytes += chunk.length;

          if (receivedBytes > maxBytes) {
            response.destroy(
              new ProviderAdapterError({
                code: 'INVALID_RESPONSE',
                message: 'The public career site response is too large.',
                retryable: false,
                status,
              }),
            );
            return;
          }

          chunks.push(chunk);
        });
        response.on('end', () => {
          resolve({
            url: parsedUrl.toString(),
            status,
            contentType:
              typeof response.headers['content-type'] === 'string'
                ? response.headers['content-type']
                : '',
            text: Buffer.concat(chunks).toString('utf8'),
          });
        });
        response.on('error', reject);
      },
    );

    const abort = () => {
      requestHandle.destroy(
        new ProviderAdapterError({
          code: 'REQUEST_ABORTED',
          message: 'The structured career site request timed out.',
          retryable: true,
        }),
      );
    };

    signal.addEventListener('abort', abort, { once: true });
    requestHandle.setTimeout(10_000, abort);
    requestHandle.on('error', reject);
    requestHandle.on('close', () => {
      signal.removeEventListener('abort', abort);
    });
    requestHandle.end();
  });
}
