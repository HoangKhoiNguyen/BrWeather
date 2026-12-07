import { PermissionsAndroid, Platform } from 'react-native';

import { clearPushToken, registerPushToken, sendPushTest } from './api/client';
import { KEYS, readJSON, writeJSON } from './storage';

/**
 * US7.2 (T7.2-1, T7.2-2): push notifications with Firebase Cloud Messaging.
 *
 * @react-native-firebase/messaging is loaded lazily, so the app still runs (alerts in the app only) when the
 * Firebase project is not set up: no google-services.json, or the server has no service account. Install the
 * packages before building: see docs/push-notifications.md.
 */

/** The few messaging calls used, whatever the installed API style (modular or namespaced). */
export interface Messaging {
  getToken(): Promise<string>;
  deleteToken(): Promise<void>;
  onTokenRefresh(cb: (token: string) => void): () => void;
  onNotificationOpenedApp(cb: (message: unknown) => void): () => void;
  getInitialNotification(): Promise<unknown | null>;
}

// eslint-disable-next-line @typescript-eslint/no-var-requires
const defaultLoad = () => require('@react-native-firebase/messaging');

/** Messaging, or null when the module is not installed or Firebase is not configured. */
export function loadMessaging(load: () => any = defaultLoad): Messaging | null {
  try {
    const mod = load();
    if (typeof mod.getMessaging === 'function') {
      const m = mod.getMessaging();
      return {
        getToken: () => mod.getToken(m),
        deleteToken: () => mod.deleteToken(m),
        onTokenRefresh: cb => mod.onTokenRefresh(m, cb),
        onNotificationOpenedApp: cb => mod.onNotificationOpenedApp(m, cb),
        getInitialNotification: () => mod.getInitialNotification(m),
      };
    }
    const m = (mod.default ?? mod)();
    return {
      getToken: () => m.getToken(),
      deleteToken: () => m.deleteToken(),
      onTokenRefresh: cb => m.onTokenRefresh(cb),
      onNotificationOpenedApp: cb => m.onNotificationOpenedApp(cb),
      getInitialNotification: () => m.getInitialNotification(),
    };
  } catch {
    return null;
  }
}

/** Android 13+ asks the user before showing notifications; older versions allow them by default. */
async function askPermission(): Promise<boolean> {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) {
    return true;
  }
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export type PushResult = 'on' | 'denied' | 'unavailable' | 'error';

export const PUSH_MESSAGE: Record<PushResult, string> = {
  on: 'Đã bật. Bạn sẽ nhận thông báo khi có cảnh báo, kể cả khi không mở app.',
  denied: 'Bạn chưa cho phép thông báo. Bật lại trong Cài đặt của điện thoại → Ứng dụng → brWeather → Thông báo.',
  unavailable: 'Bản app này chưa cấu hình thông báo đẩy. Cảnh báo vẫn hiện trong app.',
  error: 'Không bật được thông báo đẩy lúc này, thử lại sau. Cảnh báo vẫn hiện trong app.',
};

export const isPushOn = () => readJSON<boolean>(KEYS.push, false);

export async function enablePush(load?: () => any): Promise<PushResult> {
  const messaging = loadMessaging(load);
  if (!messaging) {
    return 'unavailable';
  }
  try {
    if (!(await askPermission())) {
      return 'denied';
    }
    await registerPushToken(await messaging.getToken());
    await writeJSON(KEYS.push, true);
    return 'on';
  } catch {
    return 'error';
  }
}

export async function disablePush(load?: () => any): Promise<void> {
  await writeJSON(KEYS.push, false);
  await clearPushToken().catch(() => undefined);
  await loadMessaging(load)?.deleteToken().catch(() => undefined);
}

export const testPush = () => sendPushTest();

/**
 * At start-up: re-register a refreshed token while push is on, and open the alerts tab when the app was opened
 * by tapping a notification (T7.2-1: "chạm vào mở đúng cảnh báo"). Returns the cleanup.
 */
export function initPush(onOpenAlert: () => void, load?: () => any): () => void {
  const messaging = loadMessaging(load);
  if (!messaging) {
    return () => undefined;
  }
  const subs: Array<() => void> = [];
  try {
    subs.push(
      messaging.onTokenRefresh(token => {
        isPushOn().then(on => (on ? registerPushToken(token) : undefined)).catch(() => undefined);
      }),
    );
    subs.push(messaging.onNotificationOpenedApp(() => onOpenAlert()));
    messaging
      .getInitialNotification()
      .then(m => (m ? onOpenAlert() : undefined))
      .catch(() => undefined);
  } catch {
    // Firebase not configured on this build: alerts stay in the app
  }
  return () => subs.forEach(u => u());
}
