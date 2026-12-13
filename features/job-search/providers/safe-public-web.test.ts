import { describe, expect, it, vi } from 'vitest';
import {
  fetchSafePublicText,
  isPrivateAddress,
} from './safe-public-web';

vi.mock('server-only', () => ({}));

describe('safePublicFetch', () => {
  it.each([
    ['127.0.0.1', 4],
    ['10.0.0.1', 4],
    ['100.64.0.1', 4],
    ['169.254.169.254', 4],
    ['192.0.2.1', 4],
    ['192.168.1.1', 4],
    ['198.51.100.1', 4],
    ['203.0.113.1', 4],
    ['::1', 6],
    ['fc00::1', 6],
    ['fe80::1', 6],
    ['ff02::1', 6],
    ['::ffff:127.0.0.1', 6],
  ] as const)('blocks restricted address %s', (address, family) => {
    expect(isPrivateAddress(address, family)).toBe(true);
  });

  it.each([
    ['8.8.8.8', 4],
    ['1.1.1.1', 4],
    ['2606:4700:4700::1111', 6],
  ] as const)('allows public address %s', (address, family) => {
    expect(isPrivateAddress(address, family)).toBe(false);
  });

  it.each([
    'http://example.com/jobs',
    'https://user@example.com/jobs',
    'https://example.com:8443/jobs',
  ])('rejects unsafe URL %s before making a request', async (url) => {
    await expect(
      fetchSafePublicText({
        url,
        signal: new AbortController().signal,
        maxBytes: 1_000,
      }),
    ).rejects.toMatchObject({ code: 'INVALID_CONFIGURATION' });
  });
});
