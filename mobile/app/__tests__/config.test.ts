import { apiBaseUrl, DEV_API_BASE_URL, RELEASE_API_BASE_URL } from '../src/config';

describe('API address (C-16)', () => {
  test('debug builds call the emulator host, release builds the configured server', () => {
    expect(apiBaseUrl(true)).toBe(DEV_API_BASE_URL);
    expect(apiBaseUrl(false)).toBe(RELEASE_API_BASE_URL);
  });

  test('the release address is HTTPS and ends with /api/v1', () => {
    expect(RELEASE_API_BASE_URL).toMatch(/^https:\/\/[^/]+\/api\/v1$/);
  });
});
