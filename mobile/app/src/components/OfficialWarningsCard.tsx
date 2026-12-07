import React from 'react';
import { Linking, StyleSheet, Text } from 'react-native';

import { text } from '../theme';
import { PressScale } from './anim';
import { Glass, SectionTitle } from './ui';

/**
 * US10.2 (scope narrowed after SP-02): official disaster warnings are published only as bulletins by the national
 * hydro-meteorological service, with no public API. The app does not copy, summarise or create warnings; it links
 * to the official pages.
 */
export const OFFICIAL_LINKS = [
  {
    label: 'Bản tin dự báo, cảnh báo thiên tai',
    source: 'Cục Khí tượng Thủy văn (kttv.gov.vn)',
    url: 'https://kttv.gov.vn',
  },
  {
    label: 'Cảnh báo lũ quét, sạt lở đất theo thời gian thực',
    source: 'Cục Khí tượng Thủy văn (luquetsatlo.nchmf.gov.vn)',
    url: 'https://luquetsatlo.nchmf.gov.vn',
  },
];

export function OfficialWarningsCard() {
  return (
    <Glass>
      <SectionTitle icon="🏛️">Cảnh báo thiên tai chính thức</SectionTitle>
      {OFFICIAL_LINKS.map(l => (
        <PressScale key={l.url} onPress={() => Linking.openURL(l.url)} accessibilityLabel={`Mở ${l.label}`} style={styles.link}>
          <Text style={styles.label}>{l.label} ↗</Text>
          <Text style={styles.source}>{l.source}</Text>
        </PressScale>
      ))}
      <Text style={styles.note}>
        brWeather không tự tạo hay tóm tắt cảnh báo thiên tai. Các cờ thời tiết vượt ngưỡng ở trên chỉ là theo dự báo
        của nguồn, không phải cảnh báo chính thức.
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  link: { marginTop: 10 },
  label: { fontSize: 14, fontWeight: '700', color: text.primary },
  source: { fontSize: 12, color: text.secondary, marginTop: 2 },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 10 },
});
