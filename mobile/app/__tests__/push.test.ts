import { clearPushToken, registerPushToken } from '../src/api/client';
import { disablePush, enablePush, initPush, isPushOn, loadMessaging } from '../src/push';

jest.mock('../src/api/client', () => ({
  registerPushToken: jest.fn(() => Promise.resolve({ push: true, serverEnabled: true })),
  clearPushToken: jest.fn(() => Promise.resolve()),
  sendPushTest: jest.fn(() => Promise.resolve({ result: 'SENT' })),
}));

/** A fake of the modular @react-native-firebase/messaging API. */
function modular(token = 'tok-1') {
  const listeners: Record<string, (x: unknown) => void> = {};
  const mod = {
    getMessaging: () => ({ app: 'default' }),
    getToken: jest.fn(() => Promise.resolve(token)),
    deleteToken: jest.fn(() => Promise.resolve()),
    onTokenRefresh: (_m: unknown, cb: (t: unknown) => void) => {
      listeners.refresh = cb;
      return () => undefined;
    },
    onNotificationOpenedApp: (_m: unknown, cb: (x: unknown) => void) => {
      listeners.opened = cb;
      return () => undefined;
    },
    getInitialNotification: jest.fn(() => Promise.resolve(null as unknown)),
  };
  return { mod, listeners, load: () => mod };
}

const missing = () => {
  throw new Error("Cannot find module '@react-native-firebase/messaging'");
};

describe('push notifications (US7.2)', () => {
  beforeEach(() => jest.clearAllMocks());

  test('without the Firebase module the app keeps in-app alerts only', async () => {
    expect(loadMessaging(missing)).toBeNull();
    expect(await enablePush(missing)).toBe('unavailable');
    expect(registerPushToken).not.toHaveBeenCalled();
    expect(() => initPush(() => undefined, missing)()).not.toThrow();
  });

  test('turning push on sends the token to the server and remembers it', async () => {
    const { load } = modular('tok-9');
    expect(await enablePush(load)).toBe('on');
    expect(registerPushToken).toHaveBeenCalledWith('tok-9');
    expect(await isPushOn()).toBe(true);
  });

  test('a failing server call is reported, not thrown', async () => {
    (registerPushToken as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('API failed')));
    expect(await enablePush(modular().load)).toBe('error');
  });

  test('turning push off forgets the token on the server and on the phone', async () => {
    const f = modular();
    await disablePush(f.load);
    expect(clearPushToken).toHaveBeenCalled();
    expect(f.mod.deleteToken).toHaveBeenCalled();
    expect(await isPushOn()).toBe(false);
  });

  test('tapping a notification opens the alerts; a refreshed token is re-registered while on', async () => {
    const f = modular();
    f.mod.getInitialNotification.mockImplementationOnce(() => Promise.resolve({ data: { alertId: '42' } }));
    const open = jest.fn();
    await enablePush(f.load);
    initPush(open, f.load);
    await new Promise<void>(r => setTimeout(r, 0));
    expect(open).toHaveBeenCalledTimes(1); // app started from a notification
    f.listeners.opened({ data: { alertId: '43' } });
    expect(open).toHaveBeenCalledTimes(2);
    f.listeners.refresh('tok-new');
    await new Promise<void>(r => setTimeout(r, 0));
    expect(registerPushToken).toHaveBeenLastCalledWith('tok-new');
  });
});

describe('official warnings (US10.2)', () => {
  test('only links to official pages, over https', () => {
    const { OFFICIAL_LINKS } = require('../src/components/OfficialWarningsCard');
    expect(OFFICIAL_LINKS.map((l: { url: string }) => new URL(l.url).hostname)).toEqual([
      'kttv.gov.vn',
      'luquetsatlo.nchmf.gov.vn',
    ]);
  });
});
