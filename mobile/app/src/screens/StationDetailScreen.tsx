import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getStationDetail, getStationHistory } from '../api/client';
import type { Anomaly, ForecastAccuracy, SeriesPoint, StationDetail, StationSummary } from '../api/types';
import { FadeIn, PressScale, useCountUp } from '../components/anim';
import { AnomalyExplanation } from '../components/AnomalyExplanation';
import {
  BarChart,
  ChartLegend,
  Chip,
  FarWarning,
  Glass,
  PmGauge,
  ReliabilityPill,
  ReliabilityReason,
  SectionTitle,
  vnDay,
  vnTime,
} from '../components/ui';
import { PM_SCALE_NAME, glass, pm25Level, pmColors, text } from '../theme';

const CATEGORY: Record<Anomaly['category'], { label: string; color: string; icon: string }> = {
  environment: { label: 'Ô nhiễm tăng thật', color: pmColors.veryHigh, icon: '⚠️' },
  data: { label: 'Lỗi dữ liệu', color: pmColors.none, icon: '🛠️' },
  needs_review: { label: 'Cần kiểm tra', color: pmColors.moderate, icon: '🔍' },
};

const RANGES: Array<{ days: 1 | 3 | 7; label: string }> = [
  { days: 1, label: '1 ngày' },
  { days: 3, label: '3 ngày' },
  { days: 7, label: '7 ngày' },
];

// Axis labels: hours for one day, day + hour beyond that
const dayHour = (iso: string) => `${vnTime(iso)} ${vnDay(iso, true)}`;

/** US4.2: "Dự báo 7 ngày qua lệch trung bình 6,4 µg/m³ khi đoán trước 1 giờ, ..." or "chưa đủ dữ liệu". */
export function accuracyText(acc: ForecastAccuracy | null): string {
  const ok = (acc?.horizons ?? []).filter(h => h.sufficient && h.mae !== null);
  if (ok.length === 0) {
    return 'Độ chính xác: chưa đủ dữ liệu để đánh giá (cần dự báo đã phát hành và số đo thật trong 7 ngày).';
  }
  const parts = ok.map(h => `${String(Math.round((h.mae as number) * 10) / 10).replace('.', ',')} µg/m³ khi đoán trước ${h.hours} giờ`);
  const missing = (acc?.horizons ?? []).filter(h => !h.sufficient).map(h => `${h.hours} giờ`);
  return (
    `Độ chính xác 7 ngày qua: lệch trung bình ${parts.join(', ')}.` +
    (missing.length ? ` Mốc ${missing.join(', ')}: chưa đủ dữ liệu để đánh giá.` : '')
  );
}

export default function StationDetailScreen({ station, onBack }: { station: StationSummary; onBack: () => void }) {
  const [detail, setDetail] = useState<StationDetail | null>(null);
  const [error, setError] = useState(false);
  const [days, setDays] = useState<1 | 3 | 7>(1);
  const [history, setHistory] = useState<SeriesPoint[] | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const shown = useCountUp(station.latest.pm25);
  const level = pm25Level(station.latest.pm25);

  useEffect(() => {
    setError(false);
    getStationDetail(station.id).then(setDetail, () => setError(true));
  }, [station.id]);

  // US2.3: 1 day comes with the detail call; 3 and 7 days are fetched when chosen
  useEffect(() => {
    setHistoryError(false);
    if (days === 1) {
      setHistory(null);
      return;
    }
    setHistory(null);
    getStationHistory(station.id, days).then(h => setHistory(h.points), () => setHistoryError(true));
  }, [station.id, days]);

  const series = days === 1 ? detail?.history ?? null : history;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <PressScale onPress={onBack} accessibilityLabel="Quay lại" style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </PressScale>
        <Text style={styles.topTitle} numberOfLines={1}>
          {station.name}
        </Text>
      </View>

      <FadeIn style={styles.hero}>
        <Text style={styles.value}>{shown}</Text>
        <Text style={styles.unit}>µg/m³ PM2.5</Text>
        <Text style={[styles.level, { color: level.color }]}>{level.label}</Text>
        <Text style={styles.advice}>{level.advice}</Text>
      </FadeIn>

      <FadeIn delay={100}>
        <Glass>
          <PmGauge value={station.latest.pm25} />
          <Text style={styles.note}>{PM_SCALE_NAME}</Text>
          <FarWarning km={station.distanceKm} />
          <View style={styles.footRow}>
            <ReliabilityPill level={station.latest.reliability} />
            <Text style={styles.meta}>
              {station.latest.source} · cách bạn {station.distanceKm} km
            </Text>
          </View>
          <ReliabilityReason reason={station.latest.reliabilityReason} />
        </Glass>
      </FadeIn>

      {error ? (
        <Glass>
          <Text style={styles.errorText}>Không tải được lịch sử và dự báo của trạm này.</Text>
        </Glass>
      ) : null}
      {!detail && !error ? <ActivityIndicator color="#fff" style={styles.loading} /> : null}
      {detail ? (
        <>
          <FadeIn delay={200}>
            <Glass>
              <SectionTitle icon="📈">Diễn biến PM2.5</SectionTitle>
              <View style={styles.ranges}>
                {RANGES.map(r => (
                  <Chip key={r.days} label={r.label} selected={days === r.days} onPress={() => setDays(r.days)} />
                ))}
              </View>
              {historyError ? (
                <Text style={styles.errorText}>Không tải được lịch sử {days} ngày.</Text>
              ) : series ? (
                <BarChart
                  data={series}
                  axisLabel={days === 1 ? vnTime : dayHour}
                  marks={detail.anomalies.map(a => ({ from: a.time, to: a.endTime, color: CATEGORY[a.category].color }))}
                />
              ) : (
                <ActivityIndicator color="#fff" style={styles.chartLoading} />
              )}
              <Text style={styles.note}>
                Số đo OpenAQ · khoảng trống là giờ không có dữ liệu
                {detail.anomalies.length > 0 ? ' · chấm màu dưới cột là giờ có bất thường (màu theo loại, xem bên dưới)' : ''}
              </Text>
            </Glass>
          </FadeIn>

          <FadeIn delay={320}>
            <Glass style={styles.forecastCard}>
              <SectionTitle icon="🔮">Dự báo 24 giờ tới</SectionTitle>
              {detail.forecast && detail.forecastIssuedAt ? (
                <>
                  <ChartLegend />
                  <BarChart data={detail.forecast} variant="forecast" />
                  <Text style={styles.note}>
                    Dự báo, không phải số đo · phát hành {vnTime(detail.forecastIssuedAt)} ({vnDay(detail.forecastIssuedAt)})
                    {detail.modelVersion ? ` · mô hình ${detail.modelVersion}` : ''}
                  </Text>
                  <Text style={styles.accuracy}>{accuracyText(detail.forecastAccuracy)}</Text>
                </>
              ) : (
                <View style={styles.noForecast}>
                  <Text style={styles.noForecastTitle}>Chưa có dự báo</Text>
                  <Text style={styles.note}>
                    Trạm này chưa đủ dữ liệu lịch sử để dự báo. Số đo hiện tại và 24 giờ qua vẫn hiển thị bình thường.
                  </Text>
                </View>
              )}
            </Glass>
          </FadeIn>

          <FadeIn delay={440}>
            <Glass>
              <SectionTitle icon="🧭">Bất thường 14 ngày qua</SectionTitle>
              {detail.anomalies.length === 0 ? (
                <Text style={styles.note}>Không phát hiện bất thường nào trong 14 ngày qua.</Text>
              ) : null}
              {detail.anomalies.map(a => (
                <View key={a.id} style={[styles.anomaly, { borderLeftColor: CATEGORY[a.category].color }]}>
                  <View style={styles.anomalyHead}>
                    <Text style={[styles.anomalyLabel, { color: CATEGORY[a.category].color }]}>
                      {CATEGORY[a.category].icon} {CATEGORY[a.category].label}
                    </Text>
                    <Text style={styles.meta}>
                      {vnTime(a.time)} · {vnDay(a.time, true)}
                    </Text>
                  </View>
                  <Text style={styles.body}>{a.description}</Text>
                  <AnomalyExplanation anomalyId={a.id} />
                </View>
              ))}
            </Glass>
          </FadeIn>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  ranges: { flexDirection: 'row', marginBottom: 6 },
  accuracy: { fontSize: 12, lineHeight: 17, color: text.secondary, marginTop: 8 },
  chartLoading: { marginVertical: 40 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, gap: 12 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  backText: { fontSize: 28, color: text.primary, marginTop: -4 },
  topTitle: { flex: 1, fontSize: 18, fontWeight: '700', color: text.primary },
  hero: { alignItems: 'center', paddingVertical: 18 },
  value: { fontSize: 96, fontWeight: '200', color: text.primary, lineHeight: 104 },
  unit: { fontSize: 14, color: text.secondary },
  level: { fontSize: 24, fontWeight: '800', marginTop: 6 },
  advice: { fontSize: 14, color: text.secondary, textAlign: 'center', marginTop: 4, paddingHorizontal: 40 },
  footRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, gap: 8 },
  meta: { fontSize: 12, color: text.faint },
  note: { fontSize: 11, color: text.faint, marginTop: 10 },
  loading: { marginTop: 30 },
  errorText: { color: '#fff', fontSize: 15, lineHeight: 22 },
  forecastCard: { borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.35)' },
  noForecast: { paddingVertical: 8 },
  noForecastTitle: { fontSize: 17, fontWeight: '700', color: text.primary },
  anomaly: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 6,
    marginBottom: 12,
    borderRadius: 4,
  },
  anomalyHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  anomalyLabel: { fontSize: 13, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20, color: text.primary, marginTop: 4 },
});
