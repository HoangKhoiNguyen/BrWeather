import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { FireHotspots } from '../api/types';
import { text } from '../theme';
import { vnDay, vnTime } from './ui';

/** "3 điểm cháy phát hiện từ vệ tinh trong 48 giờ qua, gần nhất cách 20,4 km (NOAA-21, 07:58 Thứ 2)." */
export function fireSummaryText(f: FireHotspots): string {
  if (f.hotspots.length === 0) {
    return `Không có điểm cháy nào được vệ tinh phát hiện quanh Hà Nội trong ${f.hours} giờ qua.`;
  }
  const nearest = f.hotspots.find(h => h.distanceKm !== null) ?? null;
  const tail = nearest
    ? `, gần nhất cách ${String(nearest.distanceKm).replace('.', ',')} km (${vnTime(nearest.acqTime)} ${vnDay(nearest.acqTime, true)})`
    : '';
  return `🔥 ${f.hotspots.length} điểm cháy phát hiện từ vệ tinh trong ${f.hours} giờ qua${tail}.`;
}

/** US10.1: count and nearest hotspot under the map, with the source and the "not a cause" note. */
export function FireSummary({ fires }: { fires: FireHotspots }) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.body}>{fireSummaryText(fires)}</Text>
      <Text style={styles.note}>
        {fires.note} Nguồn: {fires.attribution}.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: 20, marginTop: -4, marginBottom: 14 },
  body: { fontSize: 13, lineHeight: 19, color: text.primary },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 4 },
});
