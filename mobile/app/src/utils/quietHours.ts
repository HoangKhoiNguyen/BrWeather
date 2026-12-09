import { useCallback, useEffect, useState } from 'react';

import { KEYS, readJSON, writeJSON } from '../storage';

export interface QuietHoursConfig {
  enabled: boolean;
  startHour: number; // 0..23 Vietnam time
  endHour: number; // 0..23 Vietnam time
}

export const DEFAULT_QUIET_HOURS: QuietHoursConfig = {
  enabled: false,
  startHour: 22,
  endHour: 6,
};

/** Whether a given Vietnam hour (0..23) falls inside [startHour, endHour), supporting overnight spans. */
export function isInQuietHours(hourVn: number, cfg: QuietHoursConfig): boolean {
  if (!cfg.enabled || cfg.startHour === cfg.endHour) {
    return false;
  }
  if (cfg.startHour < cfg.endHour) {
    return hourVn >= cfg.startHour && hourVn < cfg.endHour;
  }
  // Overnight window, e.g. 22:00 -> 06:00
  return hourVn >= cfg.startHour || hourVn < cfg.endHour;
}

export function stepQuietHour(hour: number, delta: number): number {
  return (((hour + delta) % 24) + 24) % 24;
}

export function useQuietHours() {
  const [config, setConfig] = useState<QuietHoursConfig>(DEFAULT_QUIET_HOURS);

  useEffect(() => {
    readJSON<QuietHoursConfig>(KEYS.quietHours, DEFAULT_QUIET_HOURS).then(setConfig);
  }, []);

  const update = useCallback(
    (patch: Partial<QuietHoursConfig>) => {
      setConfig(prev => {
        const next = { ...prev, ...patch };
        writeJSON(KEYS.quietHours, next).catch(() => {});
        return next;
      });
    },
    [],
  );

  return { config, update };
}
