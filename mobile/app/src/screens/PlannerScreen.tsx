import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SAMPLE_ONLY, getRecommendations, getStations } from '../api/client';
import type { Recommendation, RecommendationResult } from '../api/types';
import { FadeIn, PressScale } from '../components/anim';
import { Chip, Glass, SampleBanner, SectionTitle, vnTime } from '../components/ui';
import { distanceKm, useLocation } from '../location';
import { glass, pm25Level, text } from '../theme';

const DURATIONS = [30, 45, 60, 90, 120];
export const MIN_DURATION = 15;
export const MAX_DURATION = 480;

const WINDOWS = [
  { label: '🌅 Sáng sớm 5–9h', start: 5, end: 9 },
  { label: '☀️ Sáng 9–12h', start: 9, end: 12 },
  { label: '🌤️ Chiều 14–18h', start: 14, end: 18 },
  { label: '🌆 Tối 18–22h', start: 18, end: 22 },
];

export function clampDuration(mins: number): number {
  return Math.max(MIN_DURATION, Math.min(MAX_DURATION, Math.round(mins)));
}

export function stepHour(hour: number, delta: number): number {
  return (((hour + delta) % 24) + 24) % 24;
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) {
    return `${m} phút`;
  }
  return m === 0 ? `${h} giờ` : `${h} giờ ${m} phút`;
}

const fmtHour = (h: number) => `${String(h).padStart(2, '0')}:00`;

export default function PlannerScreen() {
  const { place } = useLocation();
  const [duration, setDuration] = useState(45);
  const [windowIndex, setWindowIndex] = useState<number>(0); // -1 = custom
  const [customStart, setCustomStart] = useState(6);
  const [customEnd, setCustomEnd] = useState(11);
  const [result, setResult] = useState<RecommendationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const activeStart = windowIndex === -1 ? customStart : WINDOWS[windowIndex].start;
  const activeEnd = windowIndex === -1 ? customEnd : WINDOWS[windowIndex].end;
  const sameHour = activeStart === activeEnd;

  const load = useCallback(async () => {
    if (sameHour) {
      setResult(null);
      setError(false);
      return;
    }
    setError(false);
    setLoading(true);
    try {
      let r = await getRecommendations({
        lat: place.lat,
        lon: place.lon,
        durationMinutes: duration,
        windowStartHour: activeStart,
        windowEndHour: activeEnd,
      });
      // If the nearest station is offline (no PM2.5 forecast), try the nearest station that has active readings
      if (r.options.length === 0 && r.emptyReason === 'no_complete_window') {
        try {
          const list = await getStations(place.lat, place.lon);
          const candidates = list
            .filter(s => s.latest.pm25 !== null && s.name !== r.stationName)
            .sort((a, b) => {
              const okDiff = (b.latest.status === 'ok' ? 1 : 0) - (a.latest.status === 'ok' ? 1 : 0);
              return okDiff !== 0 ? okDiff : a.distanceKm - b.distanceKm;
            });
          for (const st of candidates.slice(0, 2)) {
            const alt = await getRecommendations({
              lat: st.lat,
              lon: st.lon,
              durationMinutes: duration,
              windowStartHour: activeStart,
              windowEndHour: activeEnd,
            });
            if (alt.options.length > 0) {
              r = {
                ...alt,
                stationName: st.name,
                stationDistanceKm: Math.round(distanceKm(place.lat, place.lon, st.lat, st.lon) * 10) / 10,
              };
              break;
            }
          }
        } catch {
          // Keep the original empty response cleanly
        }
      }
      setResult(r);
    } catch {
      setError(true);
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, [duration, activeStart, activeEnd, sameHour, place]);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const runKey = `${duration}-${activeStart}-${activeEnd}`;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={['#1F6FD1']} />}>
      <FadeIn style={styles.header}>
        <Text style={styles.title}>Chọn giờ ra ngoài</Text>
        <Text style={styles.subtitle}>
          {place.label} · trong 24 giờ tới · xét bụi mịn, khả năng mưa và nhiệt độ
        </Text>
        <SampleBanner sample={SAMPLE_ONLY.recommendations} />
      </FadeIn>

      <FadeIn delay={120}>
        <Glass>
          <SectionTitle icon="🏃">Thời lượng hoạt động</SectionTitle>
          <View style={styles.chips}>
            {DURATIONS.map(d => (
              <Chip key={d} label={`${d} phút`} selected={d === duration} onPress={() => setDuration(d)} />
            ))}
          </View>
          <View style={styles.stepperRow}>
            <Text style={styles.stepperLabel}>Tùy chỉnh (15–480 phút):</Text>
            <View style={styles.stepper}>
              <PressScale
                onPress={() => setDuration(d => clampDuration(d - 15))}
                accessibilityLabel="Giảm 15 phút"
                style={styles.stepBtn}>
                <Text style={styles.stepText}>−15</Text>
              </PressScale>
              <Text style={styles.stepValue}>{formatDuration(duration)}</Text>
              <PressScale
                onPress={() => setDuration(d => clampDuration(d + 15))}
                accessibilityLabel="Tăng 15 phút"
                style={styles.stepBtn}>
                <Text style={styles.stepText}>+15</Text>
              </PressScale>
            </View>
          </View>
          <View style={styles.gap} />
          <SectionTitle icon="🗓️">Khoảng giờ rảnh</SectionTitle>
          <View style={styles.chips}>
            {WINDOWS.map((w, i) => (
              <Chip key={w.label} label={w.label} selected={i === windowIndex} onPress={() => setWindowIndex(i)} />
            ))}
            <Chip
              label="🎛️ Tùy chỉnh"
              selected={windowIndex === -1}
              onPress={() => {
                if (windowIndex !== -1) {
                  setCustomStart(WINDOWS[windowIndex].start);
                  setCustomEnd(WINDOWS[windowIndex].end);
                }
                setWindowIndex(-1);
              }}
            />
          </View>
          {windowIndex === -1 ? (
            <View style={styles.customBox}>
              <View style={styles.stepperRow}>
                <Text style={styles.stepperLabel}>Bắt đầu (giờ VN)</Text>
                <View style={styles.stepper}>
                  <PressScale
                    onPress={() => setCustomStart(h => stepHour(h, -1))}
                    accessibilityLabel="Giảm giờ bắt đầu"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>−</Text>
                  </PressScale>
                  <Text style={styles.stepValue}>{fmtHour(customStart)}</Text>
                  <PressScale
                    onPress={() => setCustomStart(h => stepHour(h, 1))}
                    accessibilityLabel="Tăng giờ bắt đầu"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>+</Text>
                  </PressScale>
                </View>
              </View>
              <View style={styles.stepperRow}>
                <Text style={styles.stepperLabel}>Kết thúc (giờ VN)</Text>
                <View style={styles.stepper}>
                  <PressScale
                    onPress={() => setCustomEnd(h => stepHour(h, -1))}
                    accessibilityLabel="Giảm giờ kết thúc"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>−</Text>
                  </PressScale>
                  <Text style={styles.stepValue}>{fmtHour(customEnd)}</Text>
                  <PressScale
                    onPress={() => setCustomEnd(h => stepHour(h, 1))}
                    accessibilityLabel="Tăng giờ kết thúc"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>+</Text>
                  </PressScale>
                </View>
              </View>
              {sameHour ? (
                <Text style={styles.note}>Giờ bắt đầu và kết thúc cần khác nhau.</Text>
              ) : customEnd < customStart ? (
                <Text style={styles.note}>Khung giờ qua nửa đêm: {fmtHour(customStart)} → {fmtHour(customEnd)} hôm sau.</Text>
              ) : null}
            </View>
          ) : null}
        </Glass>
      </FadeIn>

      {loading && !refreshing ? <ActivityIndicator color="#fff" style={styles.loading} /> : null}

      {error ? (
        <Glass>
          <Text style={styles.body}>Không tải được gợi ý. Kiểm tra kết nối rồi kéo xuống để thử lại.</Text>
        </Glass>
      ) : null}

      {result && result.options.length === 0 ? (
        <Glass>
          <Text style={styles.body}>{result.message ?? 'Chưa có khung giờ phù hợp trong khoảng đã chọn.'}</Text>
          <Text style={styles.note}>
            {result.stationName ? `Trạm gần nhất (${result.stationName}) hiện chưa đủ dữ liệu dự báo PM2.5. ` : ''}
            Hãy thử chọn khung giờ khác hoặc giảm thời lượng hoạt động.
          </Text>
        </Glass>
      ) : null}

      {result?.options.map((o, i) => (
        <FadeIn key={`${runKey}-${o.start}`} delay={80 + i * 110}>
          <Option option={o} best={i === 0} rank={i + 1} />
        </FadeIn>
      ))}

      {result && result.options.length > 0 ? (
        <FadeIn key={`${runKey}-ai`} delay={420}>
          <Glass style={styles.ai}>
            <Text style={styles.aiTitle}>✨ Giải thích{result.usedFallback ? ' · văn bản mẫu' : ' · AI'}</Text>
            <Text style={styles.body}>{result.explanation}</Text>
            {result.options[0]?.reason ? <Text style={styles.note}>Lựa chọn 1: {result.options[0].reason}</Text> : null}
            <Text style={styles.note}>
              {result.stationName ? `PM2.5 dự báo của trạm ${result.stationName} (${result.stationDistanceKm} km). ` : ''}
              Mưa và nhiệt độ theo dự báo Open-Meteo.
            </Text>
          </Glass>
        </FadeIn>
      ) : null}
    </ScrollView>
  );
}

function Option({ option, best, rank }: { option: Recommendation; best: boolean; rank: number }) {
  return (
    <View style={[styles.option, best && styles.optionBest]}>
      <View style={styles.optionHead}>
        <Text style={styles.rank}>Lựa chọn {rank}</Text>
        {best ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>★ Tốt nhất</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.time}>
        {vnTime(option.start)} – {vnTime(option.end)}
      </Text>
      <View style={styles.metrics}>
        <Metric icon="🌫️" label="PM2.5" value={`${option.pm25}`} color={pm25Level(option.pm25).color} />
        <Metric icon="🌧️" label="Mưa" value={`${option.rainPct}%`} />
        <Metric icon="🌡️" label="Nhiệt độ" value={`${option.temperatureC}°`} />
      </View>
    </View>
  );
}

function Metric({ icon, label, value, color }: { icon: string; label: string; value: string; color?: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricIcon}>{icon}</Text>
      <Text style={[styles.metricValue, color ? { color } : null]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  header: { alignItems: 'center', paddingTop: 18, paddingBottom: 6 },
  title: { fontSize: 28, fontWeight: '700', color: text.primary },
  subtitle: { fontSize: 14, color: text.secondary, marginTop: 4, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  gap: { height: 10 },
  loading: { marginVertical: 20 },
  customBox: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.border,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    gap: 8,
  },
  stepperLabel: { fontSize: 13, color: text.secondary },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    minWidth: 38,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: glass.highlight,
    borderWidth: 1,
    borderColor: glass.border,
  },
  stepText: { fontSize: 13, fontWeight: '800', color: text.primary },
  stepValue: { minWidth: 74, textAlign: 'center', fontSize: 14, fontWeight: '700', color: text.primary },
  option: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 18,
    borderRadius: 24,
    backgroundColor: glass.bg,
    borderWidth: 1,
    borderColor: glass.border,
  },
  optionBest: {
    backgroundColor: glass.strong,
    borderColor: 'rgba(255,214,90,0.75)',
    borderWidth: 1.5,
    boxShadow: '0 0 26px rgba(255,200,80,0.35)',
  },
  optionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rank: { fontSize: 12, fontWeight: '700', letterSpacing: 1, color: text.faint },
  badge: { backgroundImage: 'linear-gradient(90deg, #FFD54A, #FFAA00)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontSize: 12, fontWeight: '800', color: text.dark },
  time: { fontSize: 34, fontWeight: '300', color: text.primary, marginVertical: 6 },
  metrics: { flexDirection: 'row', marginTop: 6 },
  metric: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 16, backgroundColor: glass.highlight, marginHorizontal: 3 },
  metricIcon: { fontSize: 18 },
  metricValue: { fontSize: 18, fontWeight: '700', color: text.primary, marginTop: 2 },
  metricLabel: { fontSize: 11, color: text.faint },
  ai: { borderColor: 'rgba(143,211,255,0.5)' },
  aiTitle: { fontSize: 13, fontWeight: '800', color: '#8FD3FF', marginBottom: 6 },
  body: { fontSize: 15, lineHeight: 22, color: text.primary },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 8 },
});
