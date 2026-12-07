import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { KEYS, readJSON, writeJSON } from './storage';

// US6.3: the sensitive group chosen in the settings. Only this code is stored (on the phone) and sent with a
// recommendation request; no other health information is collected.
export type Profile = 'elderly' | 'child' | 'cardio_respiratory';

export const PROFILES: Array<{ id: Profile | null; label: string }> = [
  { id: null, label: 'Không thuộc nhóm nào' },
  { id: 'elderly', label: 'Người cao tuổi' },
  { id: 'child', label: 'Trẻ nhỏ' },
  { id: 'cardio_respiratory', label: 'Người có bệnh hô hấp hoặc tim mạch' },
];

export function profileLabel(p: Profile | null): string {
  return PROFILES.find(x => x.id === p)?.label ?? PROFILES[0].label;
}

const ProfileContext = createContext<{ profile: Profile | null; setProfile: (p: Profile | null) => void }>({
  profile: null,
  setProfile: () => {},
});

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfileState] = useState<Profile | null>(null);

  useEffect(() => {
    readJSON<Profile | null>(KEYS.profile, null).then(setProfileState);
  }, []);

  const value = useMemo(
    () => ({
      profile,
      setProfile: (p: Profile | null) => {
        setProfileState(p);
        writeJSON(KEYS.profile, p).catch(() => {});
      },
    }),
    [profile],
  );
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  return useContext(ProfileContext);
}
