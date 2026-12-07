import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getRouteConditions } from '../api/client';
import type { RouteConditions, RoutePlace, RoutePoint, RouteRequest } from '../api/types';
import { FadeIn, PressScale } from '../components/anim';
import { Chip, Glass, SectionTitle, vnDay, vnTime, weatherInfo } from '../components/ui';
import { DEFAULT_PLACE, DISTRICTS, useLocation, useSavedPlaces } from '../location';
import { glass, pm25Level, pmColors, text } from '../theme';

const PROFILES: Array<{ id: RouteRequest['profile']; label: string }> = [
  { id: 'driving', label: '🛵 Xe máy / ô tô' },
  { id: 'cycling', label: '🚲 Xe đạp' },
  { id: 'walking', label: '🚶 Đi bộ' },
];
const DEPARTS = [0, 1, 2, 3];
const WINDOWS: Array<{ label: string; start: number; end: number } | null> = [
  null,
  { label: 'Sáng 6–9h', start: 6, end: 9 },
  { label: 'Chiều 16–19h', start: 16, end: 19 },
];

/** ISO time of the start of the hour `hoursAhead` from now (0 = now). */
export function departAfter(hoursAhead: number, now: number = Date.now()): string {
  return new Date(hoursAhead === 0 ? now : Math.floor(now / 3600000) * 3600000 + hoursAhead * 3600000).toISOString();
}

/** The PM2.5 a traveller meets at a point: forecast for that hour, else a fresh reading. */
export function pm25AtPoint(p: RoutePoint): number | null {
  if (p.air.forecastAtPass !== null) {
    return p.air.forecastAtPass;
  }
  return p.air.status === 'ok' ? p.air.value : null;
}

function PlacePicker({ value, onChange, choices }: { value: RoutePlace; onChange: (p: RoutePlace) => void; choices: RoutePlace[] }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      {choices.map(c => (
        <Chip key={`${c.label}-${c.lat}`} label={c.label} selected={c.label === value.label && c.lat === value.lat} onPress={() => onChange(c)} />
      ))}
    </ScrollView>
  );
}

/** US9.1 / US9.2: conditions at a few points of a trip, a summary with recommendations, best departure times. */
export default function RouteScreen() {
  const { place } = useLocation();
  const saved = useSavedPlaces();
  const choices: RoutePlace[] = [
    { label: place.label, lat: place.lat, lon: place.lon },
    ...saved.places.map(p => ({ label: `⭐ ${p.name}`, lat: p.lat, lon: p.lon })),
    ...[DEFAULT_PLACE, ...DISTRICTS].map(d => ({ label: d.label, lat: d.lat, lon: d.lon })),
  ].filter((c, i, all) => all.findIndex(x => x.label === c.label && x.lat === c.lat) === i);

  const [from, setFrom] = useState<RoutePlace>(choices[0]);
  const [to, setTo] = useState<RoutePlace>(choices.find(c => c.label !== choices[0].label) ?? choices[0]);
  const [profile, setProfile] = useState<RouteRequest['profile']>('driving');
  const [departIn, setDepartIn] = useState(0);
  const [windowIndex, setWindowIndex] = useState(0);
  const [result, setResult] = useState<RouteConditions | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');

  const run = () => {
    const w = WINDOWS[windowIndex];
    setState('loading');
    setResult(null);
    getRouteConditions({
      from,
      to,
      profile,
      departAt: departAfter(departIn),
      windowStartHour: w?.start ?? null,
      windowEndHour: w?.end ?? null,
    }).then(
      r => {
        setResult(r);
        setState('idle');
      },
      () => setState('error'),
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.header}>
        <Text style={styles.title}>Đường đi</Text>
        <Text style={styles.subtitle}>Thời tiết, bụi mịn và bất thường tại vài điểm trên tuyến</Text>
      </FadeIn>

      <FadeIn delay={100}>
        <Glass>
          <SectionTitle icon="🟢">Điểm đi</SectionTitle>
          <PlacePicker value={from} onChange={setFrom} choices={choices} />
          <View style={styles.gap} />
          <SectionTitle icon="🔴">Điểm đến</SectionTitle>
          <PlacePicker value={to} onChange={setTo} choices={choices} />
          <View style={styles.gap} />
          <SectionTitle icon="🧭">Phương tiện</SectionTitle>
          <View style={styles.chips}>
            {PROFILES.map(p => (
              <Chip key={p.id} label={p.label} selected={profile === p.id} onPress={() => setProfile(p.id)} />
            ))}
          </View>
          <SectionTitle icon="🕒">Giờ khởi hành</SectionTitle>
          <View style={styles.chips}>
            {DEPARTS.map(h => (
              <Chip key={h} label={h === 0 ? 'Bây giờ' : `${vnTime(departAfter(h))}`} selected={departIn === h} onPress={() => setDepartIn(h)} />
            ))}
          </View>
          <SectionTitle icon="✨">Gợi ý giờ khởi hành trong khoảng</SectionTitle>
          <View style={styles.chips}>
            {WINDOWS.map((w, i) => (
              <Chip key={w?.label ?? 'none'} label={w?.label ?? 'Không cần'} selected={windowIndex === i} onPress={() => setWindowIndex(i)} />
            ))}
          </View>
          <PressScale onPress={run} accessibilityLabel="Xem điều kiện trên đường" style={styles.go}>
            {state === 'loading' ? <ActivityIndicator color="#0B1530" /> : <Text style={styles.goText}>Xem điều kiện trên đường</Text>}
          </PressScale>
          {from.lat === to.lat && from.lon === to.lon ? <Text style={styles.note}>Điểm đi và điểm đến đang trùng nhau.</Text> : null}
        </Glass>
      </FadeIn>

      {state === 'error' ? (
        <Glass>
          <Text style={styles.body}>Không tải được điều kiện trên đường. Thử lại sau.</Text>
        </Glass>
      ) : null}

      {result ? (
        <>
          <FadeIn>
            <Glass>
              <SectionTitle icon="🗺️">Tóm tắt chuyến đi</SectionTitle>
              <Text style={styles.body}>{result.summary.text}</Text>
              {result.summary.recommendations.map(r => (
                <View key={r.id} style={styles.rec}>
                  <Text style={styles.recText}>• {r.message}</Text>
                  <Text style={styles.note}>{r.evidence}</Text>
                </View>
              ))}
              <Text style={styles.note}>
                {result.route.estimated
                  ? 'Tuyến ước lượng theo đường thẳng (chưa cấu hình dịch vụ tính tuyến). '
                  : `${result.route.attribution ?? result.route.source}. `}
                {result.note} {result.summary.disclaimer}
              </Text>
              <Text style={styles.note}>{result.route.safetyNotice}</Text>
            </Glass>
          </FadeIn>

          {result.departures.length > 0 ? (
            <FadeIn delay={80}>
              <Glass>
                <SectionTitle icon="⏱️">Nên khởi hành lúc</SectionTitle>
                {result.departures.map((d, i) => (
                  <View key={d.departAt} style={styles.rec}>
                    <Text style={styles.recText}>
                      {i + 1}. {vnTime(d.departAt)} {vnDay(d.departAt)} → tới khoảng {vnTime(d.arriveAt)}
                    </Text>
                    <Text style={styles.note}>{d.reason}</Text>
                  </View>
                ))}
              </Glass>
            </FadeIn>
          ) : windowIndex > 0 ? (
            <Glass>
              <Text style={styles.note}>Không đủ dữ liệu dự báo để gợi ý giờ khởi hành trong khoảng đã chọn.</Text>
            </Glass>
          ) : null}

          {result.points.map((p, i) => {
            const pm = pm25AtPoint(p);
            return (
              <FadeIn key={p.index} delay={120 + i * 80}>
                <Glass>
                  <Text style={styles.pointHead}>
                    {p.label} · {vnTime(p.passAt)}
                  </Text>
                  <Text style={styles.body}>
                    {p.weather
                      ? `${weatherInfo(p.weather.weatherCode).icon} ${p.weather.temperatureC === null ? '–' : Math.round(p.weather.temperatureC)}°C · 💧${
                          p.weather.precipitationProbPct === null ? '–' : Math.round(p.weather.precipitationProbPct)
                        }% · 💨${p.weather.windKmh === null ? '–' : Math.round(p.weather.windKmh)} km/h`
                      : 'Không có dữ liệu thời tiết'}
                  </Text>
                  <Text style={[styles.body, pm !== null ? { color: pm25Level(pm).color } : null]}>
                    PM2.5 {pm === null ? 'không có dữ liệu' : `${Math.round(pm)} µg/m³ (${pm25Level(pm).label.toLowerCase()})`}
                  </Text>
                  <Text style={styles.note}>
                    {p.air.stationName
                      ? `Trạm ${p.air.stationName}, cách ${p.air.distanceKm} km · ${p.air.forecastAtPass !== null ? 'dự báo lúc đi qua' : 'số đo mới nhất'}`
                      : 'Không có trạm đo gần'}
                  </Text>
                  {p.anomalies.map(a => (
                    <Text key={a.id} style={styles.anomaly}>
                      ⚠️ Đang có bất thường: {a.description}
                    </Text>
                  ))}
                </Glass>
              </FadeIn>
            );
          })}
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  header: { alignItems: 'center', paddingTop: 18, paddingBottom: 6 },
  title: { fontSize: 28, fontWeight: '700', color: text.primary },
  subtitle: { fontSize: 14, color: text.secondary, marginTop: 4, marginBottom: 12, textAlign: 'center', paddingHorizontal: 20 },
  gap: { height: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  go: { marginTop: 8, paddingVertical: 13, borderRadius: 16, alignItems: 'center', backgroundColor: '#FFFFFF' },
  goText: { fontSize: 15, fontWeight: '800', color: text.dark },
  body: { fontSize: 14, lineHeight: 21, color: text.primary },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 6 },
  rec: { marginTop: 8 },
  recText: { fontSize: 14, fontWeight: '600', color: text.primary },
  pointHead: { fontSize: 16, fontWeight: '700', color: text.primary, marginBottom: 6 },
  anomaly: { fontSize: 12, color: pmColors.moderate, marginTop: 6 },
  card: { borderColor: glass.border },
});
