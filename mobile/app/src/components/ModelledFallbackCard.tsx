import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { compareSources } from '../api/client';
import type { ComparedSource, StationSummary } from '../api/types';
import { useLocation } from '../location';
import { FAR_STATION_KM, pm25Level, text } from '../theme';
import { Glass, SectionTitle, vnTime } from './ui';

/**
 * Constitution-compliant fallback for sparse station coverage:
 * Only shown when there is NO fresh OpenAQ station or the nearest station is > 10 km away.
 * Displays Open-Meteo Air Quality modelled PM2.5 with explicit "Dữ liệu mô hình" labelling.
 */
export function ModelledFallbackCard({ nearest }: { nearest: StationSummary | null }) {
  const { place } = useLocation();
  const [modelled, setModelled] = useState<ComparedSource | null>(null);

  const shouldShow = !nearest || nearest.distanceKm > FAR_STATION_KM;

  useEffect(() => {
    if (!shouldShow) {
      setModelled(null);
      return;
    }
    let active = true;
    compareSources(place.lat, place.lon).then(
      res => {
        if (!active) {
          return;
        }
        const hit = res.sources.find(
          s => s.kind === 'modelled' && s.status === 'ok' && s.value !== null,
        );
        setModelled(hit ?? null);
      },
      () => active && setModelled(null),
    );
    return () => {
      active = false;
    };
  }, [shouldShow, place]);

  if (!shouldShow || !modelled || modelled.value === null) {
    return null;
  }

  const level = pm25Level(modelled.value);

  return (
    <Glass style={styles.card}>
      <SectionTitle icon="🌐">Ước lượng mô hình tại vị trí của bạn</SectionTitle>
      <View style={styles.row}>
        <Text style={[styles.value, { color: level.color }]}>{Math.round(modelled.value)}</Text>
        <View style={styles.right}>
          <Text style={[styles.level, { color: level.color }]}>
            {modelled.unit} · {level.label}
          </Text>
          <Text style={styles.meta}>
            {modelled.name} · Dữ liệu mô hình{modelled.gridKm ? ` (lưới ~${modelled.gridKm} km)` : ''}
            {modelled.measuredAt ? ` · ${vnTime(modelled.measuredAt)}` : ''}
          </Text>
        </View>
      </View>
      <Text style={styles.note}>
        {!nearest
          ? 'Hiện chưa có số đo mới từ trạm quan trắc gần đây; số liệu mô hình này chỉ mang tính tham khảo.'
          : `Trạm đo thật gần nhất cách ${nearest.distanceKm} km (xa hơn ${FAR_STATION_KM} km); số liệu mô hình này giúp tham khảo thêm tại đúng tọa độ bạn chọn.`}
      </Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: { borderStyle: 'dashed', borderColor: 'rgba(143,211,255,0.45)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  value: { fontSize: 42, fontWeight: '300' },
  right: { flex: 1 },
  level: { fontSize: 15, fontWeight: '800' },
  meta: { fontSize: 12, color: text.secondary, marginTop: 2 },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 8 },
});
