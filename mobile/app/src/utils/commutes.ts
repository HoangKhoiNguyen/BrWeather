import { useCallback, useEffect, useState } from 'react';

import type { RoutePlace, RouteRequest } from '../api/types';
import { KEYS, readJSON, writeJSON } from '../storage';

export const MAX_SAVED_COMMUTES = 5;

export interface SavedCommute {
  id: string;
  name: string;
  from: RoutePlace;
  to: RoutePlace;
  profile: RouteRequest['profile'];
  vehicle?: string;
}

function samePoint(a: RoutePlace, b: RoutePlace): boolean {
  return Math.abs(a.lat - b.lat) < 1e-5 && Math.abs(a.lon - b.lon) < 1e-5;
}

/** Add or rename a saved commute route (max 5, stored only on this phone). Pure, for tests. */
export function addSavedCommute(
  list: SavedCommute[],
  item: Omit<SavedCommute, 'id'>,
): SavedCommute[] {
  const name = item.name.trim();
  if (!name) {
    throw new Error('Hãy đặt tên cho tuyến đường (ví dụ: Đi làm sáng).');
  }
  if (samePoint(item.from, item.to)) {
    throw new Error('Điểm đi và điểm đến đang trùng nhau.');
  }
  const existingIdx = list.findIndex(
    c => samePoint(c.from, item.from) && samePoint(c.to, item.to) && c.profile === item.profile,
  );
  if (existingIdx >= 0) {
    return list.map((c, i) => (i === existingIdx ? { ...c, name } : c));
  }
  if (list.length >= MAX_SAVED_COMMUTES) {
    throw new Error(`Chỉ lưu được tối đa ${MAX_SAVED_COMMUTES} tuyến quen thuộc. Hãy xóa bớt một tuyến trước.`);
  }
  return [...list, { ...item, name, id: `${Date.now()}-${list.length}` }];
}

export function useSavedCommutes() {
  const [commutes, setCommutes] = useState<SavedCommute[]>([]);

  useEffect(() => {
    readJSON<SavedCommute[]>(KEYS.commutes, []).then(setCommutes);
  }, []);

  const save = useCallback((next: SavedCommute[]) => {
    setCommutes(next);
    writeJSON(KEYS.commutes, next).catch(() => {});
  }, []);

  const add = useCallback(
    (item: Omit<SavedCommute, 'id'>) => save(addSavedCommute(commutes, item)),
    [commutes, save],
  );
  const remove = useCallback(
    (id: string) => save(commutes.filter(c => c.id !== id)),
    [commutes, save],
  );

  return { commutes, add, remove };
}
