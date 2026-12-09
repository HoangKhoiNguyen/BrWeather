import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getFires, getStations } from '../api/client';
import type { FireHotspots, StationSummary } from '../api/types';
import { AdviceCard } from '../components/AdviceCard';
import { DailyBriefingCard } from '../components/DailyBriefingCard';
import { FireSummary } from '../components/FireSummary';
import { ModelledFallbackCard } from '../components/ModelledFallbackCard';
import { SourceComparisonCard } from '../components/SourceComparisonCard';
import { FadeIn, PressScale, Pulse, useCountUp } from '../components/anim';
import { StationMap } from '../components/StationMap';
import {
  Chip,
  FarWarning,
  Glass,
  PmGauge,
  ReliabilityPill,
  ReliabilityReason,
  SampleBanner,
  SectionTitle,
  vnTime,
} from '../components/ui';
import { useLocation, useSavedPlaces } from '../location';
import { FAR_STATION_KM, PM_SCALE_NAME, glass, pm25Level, pmColors, text } from '../theme';

export default function OverviewScreen({
  onOpen,
  onPickPlace,
  onOpenSettings,
  onOpenPlanner,
  onOpenWeather,
}: {
  onOpen: (s: StationSummary) => void;
  onPickPlace: () => void;
  onOpenSettings: () => void;
  onOpenPlanner?: () => void;
  onOpenWeather?: () => void;
}) {
  const { place, setPlace } = useLocation();
  const saved = useSavedPlaces();
  const [stations, setStations] = useState<StationSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [fires, setFires] = useState<FireHotspots | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(false);
      // Fire hotspots are optional context (US10.1): a failure there never blocks the air quality screen
      getFires(place.lat, place.lon).then(setFires, () => setFires(null));
      setStations(await getStations(place.lat, place.lon));
    } catch {
      setError(true);
    }
  }, [place]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Hero shows the nearest station with a fresh reading; if none are fresh, falls back to the nearest station with a last-known reading (labelled stale)
  const nearest =
    stations?.filter(s => s.latest.status === 'ok' && s.latest.pm25 !== null).sort((a, b) => a.distanceKm - b.distanceKm)[0] ??
    stations?.filter(s => s.latest.pm25 !== null).sort((a, b) => a.distanceKm - b.distanceKm)[0];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={['#1F6FD1']} />}>
      <FadeIn>
        <View style={styles.headerRow}>
          <View style={styles.headerSide} />
          <PressScale onPress={onPickPlace} accessibilityLabel="Đổi địa điểm" style={styles.header}>
            <Text style={styles.place} numberOfLines={1}>
              📍 {place.label}
            </Text>
            <Text style={styles.headerSub}>
              {place.source === 'gps' ? 'Vị trí hiện tại' : 'Hà Nội'} · Chất lượng không khí · <Text style={styles.change}>Đổi ▾</Text>
            </Text>
          </PressScale>
          <PressScale onPress={onOpenSettings} accessibilityLabel="Mở cài đặt" style={styles.settingsBtn}>
            <Text style={styles.settingsIcon}>⚙️</Text>
          </PressScale>
        </View>
        {saved.places.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.savedStrip}>
            {saved.places.map(p => {
              const active = Math.abs(place.lat - p.lat) < 1e-5 && Math.abs(place.lon - p.lon) < 1e-5;
              return (
                <Chip
                  key={`${p.lat},${p.lon}`}
                  label={`⭐ ${p.name}`}
                  selected={active}
                  onPress={() => setPlace({ label: p.name, lat: p.lat, lon: p.lon, source: 'manual' })}
                />
              );
            })}
          </ScrollView>
        ) : null}
        <SampleBanner />
      </FadeIn>

      {error ? (
        <Glass>
          <Text style={styles.body}>Không tải được dữ liệu. Kéo xuống để thử lại.</Text>
        </Glass>
      ) : null}
      {!stations && !error ? <ActivityIndicator style={styles.loading} color="#fff" /> : null}

      {stations ? (
        <FadeIn delay={80}>
          <DailyBriefingCard
            station={nearest ?? null}
            onOpenPlanner={onOpenPlanner}
            onOpenWeather={onOpenWeather}
          />
        </FadeIn>
      ) : null}

      {nearest ? (
        <FadeIn delay={120}>
          <Hero station={nearest} onPress={() => onOpen(nearest)} />
        </FadeIn>
      ) : null}

      {stations ? (
        <FadeIn delay={150}>
          <ModelledFallbackCard nearest={nearest ?? null} />
        </FadeIn>
      ) : null}

      {nearest ? (
        <FadeIn delay={180}>
          <SourceComparisonCard />
        </FadeIn>
      ) : null}

      {stations ? (
        <FadeIn delay={240}>
          <AdviceCard onOpenSettings={onOpenSettings} />
        </FadeIn>
      ) : null}

      {stations ? (
        <FadeIn delay={300}>
          <StationMap stations={stations} place={place} onOpen={onOpen} fires={fires?.hotspots ?? []} />
          {fires ? <FireSummary fires={fires} /> : null}
        </FadeIn>
      ) : null}

      {stations ? (
        <FadeIn delay={360}>
          <Glass style={styles.listCard}>
            <View style={styles.listHead}>
              <SectionTitle icon="📡">Trạm quan trắc</SectionTitle>
            </View>
            {stations.map((s, i) => (
              <StationRow key={s.id} station={s} last={i === stations.length - 1} onPress={() => onOpen(s)} />
            ))}
          </Glass>
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

function Hero({ station, onPress }: { station: StationSummary; onPress: () => void }) {
  const { latest } = station;
  const level = pm25Level(latest.pm25);
  const shown = useCountUp(latest.pm25);
  return (
    <PressScale onPress={onPress} accessibilityLabel={`Xem chi tiết trạm ${station.name}`} style={styles.hero}>
      <View style={styles.liveRow}>
        <Pulse color={latest.status === 'ok' ? pmColors.good : pmColors.moderate} />
        <Text style={styles.live}>
          Trạm gần nhất · {station.distanceKm} km{latest.status === 'stale' ? ' · ⚠️ Dữ liệu cũ' : ''}
        </Text>
      </View>
      <Text style={styles.heroName}>{station.name}</Text>
      <View style={styles.valueRow}>
        <Text style={styles.value}>{shown}</Text>
        <View>
          <Text style={styles.unit}>µg/m³</Text>
          <Text style={styles.unit}>PM2.5</Text>
        </View>
      </View>
      <Text style={[styles.level, { color: level.color }]}>{level.label}</Text>
      <PmGauge value={latest.pm25} />
      <Text style={styles.scale}>{PM_SCALE_NAME}</Text>
      <FarWarning km={station.distanceKm} />
      <View style={styles.heroFoot}>
        <ReliabilityPill level={latest.reliability} />
        <Text style={styles.meta}>
          {latest.source} · {latest.kind === 'observed' ? 'Số đo' : 'Mô hình'}
          {latest.measuredAt ? ` · ${vnTime(latest.measuredAt)}` : ''}
        </Text>
      </View>
      <ReliabilityReason reason={latest.reliabilityReason} />
    </PressScale>
  );
}

function StationRow({ station, last, onPress }: { station: StationSummary; last: boolean; onPress: () => void }) {
  const { latest } = station;
  const level = pm25Level(latest.pm25);
  return (
    <PressScale onPress={onPress} accessibilityLabel={`Trạm ${station.name}`} style={[styles.row, !last && styles.rowLine]}>
      <View style={[styles.rowBar, { backgroundColor: level.color }]} />
      <View style={styles.rowMain}>
        <Text style={styles.rowName} numberOfLines={1}>
          {station.name}
        </Text>
        <Text style={styles.meta}>
          {station.distanceKm} km{station.distanceKm > FAR_STATION_KM ? ' ⚠️ xa' : ''}
          {latest.measuredAt ? ` · ${vnTime(latest.measuredAt)}` : ''}
          {latest.status === 'stale' ? ' · Dữ liệu cũ' : ''}
        </Text>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.rowValue}>{latest.pm25 === null ? '–' : Math.round(latest.pm25)}</Text>
        <Text style={[styles.rowLevel, { color: level.color }]}>
          {latest.pm25 === null ? 'Không có dữ liệu' : level.label}
        </Text>
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  headerSide: { width: 40 },
  header: { flex: 1, alignItems: 'center' },
  settingsBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.bg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  settingsIcon: { fontSize: 18 },
  savedStrip: { paddingHorizontal: 16, paddingBottom: 6 },
  place: { fontSize: 26, fontWeight: '600', color: text.primary },
  headerSub: { fontSize: 14, color: text.secondary, marginTop: 2 },
  change: { color: text.primary, fontWeight: '700' },
  scale: { fontSize: 11, color: text.faint, marginTop: 6 },
  loading: { marginTop: 80 },
  hero: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 22,
    borderRadius: 30,
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
    boxShadow: '0 14px 34px rgba(0,0,0,0.25)',
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  live: { fontSize: 12, color: text.secondary, fontWeight: '600' },
  heroName: { fontSize: 19, fontWeight: '700', color: text.primary, marginTop: 8 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, marginTop: 4 },
  value: {
    fontSize: 92,
    fontWeight: '200',
    color: text.primary,
    lineHeight: 100,
    textShadowColor: 'rgba(0,0,0,0.2)',
    textShadowRadius: 12,
  },
  unit: { fontSize: 14, color: text.secondary, marginBottom: 4 },
  level: { fontSize: 22, fontWeight: '800', marginBottom: 14 },
  heroFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, gap: 8 },
  meta: { fontSize: 12, color: text.faint },
  body: { fontSize: 15, lineHeight: 22, color: text.primary },
  bold: { fontWeight: '800' },
  note: { fontSize: 11, color: text.faint, marginTop: 10 },
  listCard: { paddingHorizontal: 0, paddingBottom: 6 },
  listHead: { paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 18, gap: 12 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.border },
  rowBar: { width: 4, height: 38, borderRadius: 2 },
  rowMain: { flex: 1 },
  rowName: { fontSize: 16, fontWeight: '600', color: text.primary },
  rowRight: { alignItems: 'flex-end' },
  rowValue: { fontSize: 26, fontWeight: '300', color: text.primary },
  rowLevel: { fontSize: 11, fontWeight: '700' },
});
