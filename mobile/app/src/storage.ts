import AsyncStorage from '@react-native-async-storage/async-storage';

// Everything the app keeps lives only on this phone (no account, no login): the sensitive group (US6.3),
// saved places (US1.4) and the anonymous device id used for alerts (US7.1).
const KEYS = {
  profile: 'brweather.profile',
  places: 'brweather.savedPlaces',
  commutes: 'brweather.savedCommutes',
  quietHours: 'brweather.quietHours',
  onboarded: 'brweather.onboarded',
  deviceId: 'brweather.deviceId',
  push: 'brweather.push',
} as const;

export async function readJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export async function writeJSON(key: string, value: unknown): Promise<void> {
  await AsyncStorage.setItem(key, JSON.stringify(value));
}

export { KEYS };

/** Random RFC 4122 version 4 id; not tied to the phone, the account or the person. */
export function uuidV4(random: () => number = Math.random): string {
  const hex = '0123456789abcdef';
  let out = '';
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      out += '-';
    } else if (i === 14) {
      out += '4';
    } else if (i === 19) {
      out += hex[(Math.floor(random() * 16) & 0x3) | 0x8];
    } else {
      out += hex[Math.floor(random() * 16)];
    }
  }
  return out;
}

/** The anonymous id of this install, created on first use (US7.1). */
export async function getDeviceId(): Promise<string> {
  const existing = await readJSON<string | null>(KEYS.deviceId, null);
  if (existing) {
    return existing;
  }
  const id = uuidV4();
  await writeJSON(KEYS.deviceId, id);
  return id;
}

/** Delete everything the app stored on this phone (settings screen). */
export async function clearAll(): Promise<void> {
  await AsyncStorage.removeMany(Object.values(KEYS));
}
