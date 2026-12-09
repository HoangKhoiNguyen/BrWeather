import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { getRecommendations, getWeather } from '../api/client';
import type { Recommendation, StationSummary, Weather } from '../api/types';
import { useLocation } from '../location';
import { useProfile } from '../profile';
import { glass, text } from '../theme';
import { buildDailyBriefing } from '../utils/briefing';
import { PressScale } from './anim';
import { Glass, SectionTitle } from './ui';

/**
 * 5-second "What should I do today?" summary card at the top of OverviewScreen.
 * Combines real PM2.5 + weather + best outdoor window into one glanceable card.
 */
export function DailyBriefingCard({
  station,
  onOpenPlanner,
  onOpenWeather,
}: {
  station: StationSummary | null;
  onOpenPlanner?: () => void;
  onOpenWeather?: () => void;
}) {
  const { place } = useLocation();
  const { profile } = useProfile();
  const [weather, setWeather] = useState<Weather | null>(null);
  const [bestSlot, setBestSlot] = useState<Recommendation | null>(null);

  useEffect(() => {
    let active = true;
    getWeather(place.lat, place.lon).then(
      w => active && setWeather(w),
      () => active && setWeather(null),
    );
    // Look for the cleanest 60-minute window in daytime (06:00–21:00 VN)
    getRecommendations({
      lat: place.lat,
      lon: place.lon,
      durationMinutes: 60,
      windowStartHour: 6,
      windowEndHour: 21,
    }).then(
      r => active && setBestSlot(r.options[0] ?? null),
      () => active && setBestSlot(null),
    );
    return () => {
      active = false;
    };
  }, [place]);

  const briefing = buildDailyBriefing({ station, weather, bestSlot, profile });
  if (!briefing) {
    return null;
  }

  return (
    <Glass style={styles.card}>
      <View style={styles.head}>
        <SectionTitle icon="⚡">Tóm tắt nhanh hôm nay</SectionTitle>
        {onOpenWeather ? (
          <PressScale onPress={onOpenWeather} accessibilityLabel="Xem chi tiết thời tiết">
            <Text style={styles.link}>Thời tiết ›</Text>
          </PressScale>
        ) : null}
      </View>
      <Text style={styles.headline}>{briefing.headline}</Text>
      <View style={styles.badges}>
        {briefing.badges.map(b => (
          <View key={b.id} style={[styles.badge, { borderColor: b.color }]}>
            <Text style={styles.badgeText}>
              {b.icon} {b.text}
            </Text>
          </View>
        ))}
      </View>
      {briefing.bestWindow ? (
        <PressScale
          onPress={() => onOpenPlanner?.()}
          accessibilityLabel={`Khung giờ ra ngoài thoáng nhất ${briefing.bestWindow}`}
          style={styles.windowRow}>
          <Text style={styles.windowText}>🏃 Khung giờ thoáng nhất (60p): {briefing.bestWindow}</Text>
          {onOpenPlanner ? <Text style={styles.windowArrow}>›</Text> : null}
        </PressScale>
      ) : null}
      <Text style={styles.note}>{briefing.sourcesNote}</Text>
    </Glass>
  );
}

const styles = StyleSheet.create({
  card: {
    borderColor: 'rgba(143,211,255,0.45)',
    backgroundColor: glass.strong,
  },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { fontSize: 12, fontWeight: '700', color: '#8FD3FF', marginBottom: 10 },
  headline: { fontSize: 16, fontWeight: '700', color: text.primary, marginBottom: 10 },
  badges: { gap: 6 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderLeftWidth: 3,
    backgroundColor: glass.highlight,
  },
  badgeText: { fontSize: 13, fontWeight: '600', color: text.primary },
  windowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  windowText: { fontSize: 13, fontWeight: '700', color: '#8FD3FF', flex: 1 },
  windowArrow: { fontSize: 18, fontWeight: '700', color: '#8FD3FF', marginLeft: 8 },
  note: { fontSize: 11, lineHeight: 15, color: text.faint, marginTop: 10 },
});
