/**
 * Backend address (C-16).
 *
 * - Debug build (`npm run android`, emulator): the Android emulator reaches the host machine at 10.0.2.2.
 * - Release APK for real phones: set RELEASE_API_BASE_URL to the team server's HTTPS address before
 *   `gradlew assembleRelease`. Release builds do not allow plain http (usesCleartextTraffic=false), and the
 *   Gradle build stops while this file still contains the placeholder. See docs/release-apk.md.
 */
export const DEV_API_BASE_URL = 'http://10.0.2.2:8080/api/v1';
export const RELEASE_API_BASE_URL = 'https://CHANGE-ME.example/api/v1';

export function apiBaseUrl(isDev: boolean): string {
  return isDev ? DEV_API_BASE_URL : RELEASE_API_BASE_URL;
}

export const API_BASE_URL = apiBaseUrl(typeof __DEV__ === 'undefined' ? true : __DEV__);
