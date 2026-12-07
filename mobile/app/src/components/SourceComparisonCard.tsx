import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { compareSources } from '../api/client';
import type { ComparedSource, SourceComparison } from '../api/types';
import { useLocation } from '../location';
import { pmColors, text } from '../theme';
import { PressScale } from './anim';
import { Glass, vnDay, vnTime } from './ui';

const KIND: Record<string, string> = { observed: 'số đo tại trạm', modelled: 'dữ liệu mô hình' };
const SCALE: Record<string, string> = { ugm3: 'µg/m³', us_aqi: 'chỉ số AQI (thang Mỹ)', vn_aqi: 'VN_AQI' };

/** One line per source: value and scale, kind, distance, time; or why it has no number. */
export function sourceLine(s: ComparedSource): string {
  if (s.status === 'not_configured') {
    return 'Chưa bật nguồn này trên máy chủ.';
  }
  if (s.value === null || s.status === 'unavailable') {
    return 'Không lấy được số liệu lúc này.';
  }
  const value = s.scale === 'ugm3' ? `${Math.round(s.value)} µg/m³` : `${Math.round(s.value)} ${SCALE[s.scale] ?? s.scale}`;
  const where =
    s.gridKm !== null ? `ô lưới khoảng ${s.gridKm} km` : s.distanceKm !== null ? `cách ${s.distanceKm} km` : null;
  const when = s.measuredAt ? `${vnTime(s.measuredAt)} ${vnDay(s.measuredAt, true)}` : null;
  return [value, KIND[s.kind] ?? s.kind, where, when, s.status === 'stale' ? 'dữ liệu cũ' : null]
    .filter(Boolean)
    .join(' · ');
}

/** US4.3 (T4.3-4): the app's PM2.5 next to other sources, and one sentence on why they differ. Loads on tap. */
export function SourceComparisonCard() {
  const { place } = useLocation();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<SourceComparison | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  const load = () => {
    setOpen(true);
    setState('loading');
    compareSources(place.lat, place.lon).then(
      d => {
        setData(d);
        setState('idle');
      },
      () => setState('error'),
    );
  };

  return (
    <Glass>
      <PressScale onPress={open ? () => setOpen(false) : load} accessibilityLabel="Vì sao số này khác nguồn khác">
        <Text style={styles.title}>🔎 Vì sao số này khác ứng dụng khác? {open ? '▾' : '▸'}</Text>
      </PressScale>
      {open && state === 'loading' ? <ActivityIndicator color="#FFFFFF" style={styles.gap} /> : null}
      {open && state === 'error' ? <Text style={styles.body}>Không tải được so sánh nguồn. Thử lại sau.</Text> : null}
      {open && state === 'idle' && data ? (
        <View>
          {data.sources.map(s => (
            <View key={s.name} style={styles.row}>
              <Text style={styles.name}>
                {s.name}
                {s.stationName ? ` – ${s.stationName}` : ''}
              </Text>
              <Text style={styles.body}>{sourceLine(s)}</Text>
            </View>
          ))}
          <Text style={styles.sentence}>{data.sentence}</Text>
          <Text style={styles.note}>
            {data.note} Nguồn: {data.sources.map(s => s.attribution).join('; ')}.
          </Text>
        </View>
      ) : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700', color: text.primary },
  gap: { marginTop: 10 },
  row: { marginTop: 10 },
  name: { fontSize: 14, fontWeight: '700', color: text.primary },
  body: { fontSize: 13, lineHeight: 19, color: text.secondary },
  sentence: { fontSize: 14, lineHeight: 21, color: pmColors.good, marginTop: 12 },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 8 },
});
