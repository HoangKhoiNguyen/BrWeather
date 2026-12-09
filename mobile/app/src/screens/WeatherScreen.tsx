import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getWeather } from '../api/client';
import type { Weather, WeatherFlag } from '../api/types';
import { FadeIn, PressScale, useCountUp, useGrow } from '../components/anim';
import { OfficialWarningsCard } from '../components/OfficialWarningsCard';
import { WeatherHeroIcon } from '../components/sky';
import { Glass, SampleBanner, SectionTitle, fmt, vnDay, vnTime, weatherInfo } from '../components/ui';
import { useLocation } from '../location';
import { STALE_HOURS, glass, isStale, pmColors, skyFor, tempRamp, text, uvRamp, vnHourOf } from '../theme';
import { buildLifestyleInsights } from '../utils/lifestyle';
import type { InsightTone } from '../utils/lifestyle';

// The API sends one decimal (e.g. 19.5); whole degrees keep the layout on one line
const fmtDeg = (v: number | null): string => (v === null ? '–' : `${Math.round(v)}°`);
const fmtDegC = (v: number | null): string => (v === null ? NO_DATA : `${Math.round(v)}°C`);
const NO_DATA = 'Không có dữ liệu';

/** Dew point (°C) from temperature and relative humidity, Magnus formula; null when an input is missing. */
export function dewPointC(tempC: number | null, humidityPct: number | null): number | null {
  if (tempC === null || humidityPct === null || humidityPct <= 0) {
    return null;
  }
  const a = 17.62;
  const b = 243.12;
  const g = Math.log(humidityPct / 100) + (a * tempC) / (b + tempC);
  return (b * g) / (a - g);
}

const COMPASS_POINTS = ['Bắc', 'Đông Bắc', 'Đông', 'Đông Nam', 'Nam', 'Tây Nam', 'Tây', 'Tây Bắc'];

/** Wind direction (degrees the wind comes FROM, meteorological) as a Vietnamese compass point. */
export function windFrom(deg: number): string {
  return COMPASS_POINTS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

export default function WeatherScreen({
  onPickPlace,
  onOpenSettings,
}: {
  onPickPlace?: () => void;
  onOpenSettings?: () => void;
} = {}) {
  const { place } = useLocation();
  const [w, setW] = useState<Weather | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      setW(await getWeather(place.lat, place.lon));
    } catch {
      setError(true);
    }
  }, [place]);

  useEffect(() => {
    setW(null);
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (error) {
    return (
      <ScrollView
        contentContainerStyle={styles.errorBox}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={['#1F6FD1']} />}>
        <Glass>
          <Text style={styles.errorText}>Chưa có dữ liệu thời tiết cho {place.label}. Kéo xuống để thử lại hoặc chọn địa điểm khác.</Text>
        </Glass>
      </ScrollView>
    );
  }

  if (!w) {
    return <ActivityIndicator style={styles.loading} color="#fff" />;
  }

  const night = skyFor(w.current.weatherCode, w.fetchedAt) === 'night';
  const today = w.daily[0];
  const stale = isStale(w.fetchedAt);
  const dew = dewPointC(w.current.temperatureC, w.current.humidityPct);
  const insights = buildLifestyleInsights(w, dew);

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={['#1F6FD1']} />}>
      <FadeIn style={styles.hero}>
        <View style={styles.topRow}>
          <View style={styles.topSide} />
          {onPickPlace ? (
            <PressScale onPress={onPickPlace} accessibilityLabel="Đổi địa điểm" style={styles.placeBtn}>
              <Text style={styles.place} numberOfLines={1}>
                📍 {place.label} ▾
              </Text>
            </PressScale>
          ) : (
            <Text style={styles.place}>{place.label}</Text>
          )}
          {onOpenSettings ? (
            <PressScale onPress={onOpenSettings} accessibilityLabel="Mở cài đặt" style={styles.settingsBtn}>
              <Text style={styles.settingsIcon}>⚙️</Text>
            </PressScale>
          ) : (
            <View style={styles.topSide} />
          )}
        </View>
        <WeatherHeroIcon code={w.current.weatherCode} night={night} />
        <BigTemp value={w.current.temperatureC} />
        <Text style={styles.condition}>{weatherInfo(w.current.weatherCode, night).label}</Text>
        <Text style={styles.hiLo}>
          C: {fmtDegC(today?.maxC ?? null)}   T: {fmtDegC(today?.minC ?? null)}   ·   Cảm giác {fmtDegC(w.current.apparentC)}
        </Text>
        <View style={styles.badges}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {w.kind === 'observed' ? 'Số đo' : 'Dữ liệu mô hình'} – {w.source}
            </Text>
          </View>
          <View style={[styles.badge, stale && styles.badgeStale]}>
            <Text style={styles.badgeText}>
              {stale ? '⚠️ Cũ · ' : ''}Cập nhật {vnTime(w.fetchedAt)}
            </Text>
          </View>
        </View>
        {stale ? (
          <Text style={styles.staleNote}>Chưa lấy được số liệu mới hơn {STALE_HOURS} giờ, đang hiển thị bản đã lưu.</Text>
        ) : null}
        <SampleBanner />
      </FadeIn>

      <FadeIn delay={150}>
        <Glass style={styles.noSidePad}>
          <View style={styles.padded}>
            <SectionTitle icon="🕒">Dự báo theo giờ (°C)</SectionTitle>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hours}>
            {w.hourly.map((h, i) => {
              // Crossing midnight (Vietnam time) starts a new day: mark it so 01:00 is never read as today
              const newDay = i > 0 && vnHourOf(h.time) === 0;
              const rain = h.precipitationProbPct;
              return (
                <React.Fragment key={h.time}>
                  {newDay ? (
                    <View style={styles.dayBreak}>
                      <View style={styles.dayBreakLine} />
                      <Text style={styles.dayBreakText} numberOfLines={1}>
                        {vnDay(h.time, true)}
                      </Text>
                    </View>
                  ) : null}
                  <View
                    style={[styles.hour, i === 0 && styles.hourNow]}
                    accessibilityLabel={`${i === 0 ? 'Bây giờ' : vnTime(h.time)}, khả năng có mưa ${rain ?? 'không rõ'} phần trăm`}>
                    <Text style={styles.hourDay}>{i === 0 ? 'Hôm nay' : newDay ? vnDay(h.time, true) : ' '}</Text>
                    <Text style={styles.hourTime}>{i === 0 ? 'Bây giờ' : vnTime(h.time)}</Text>
                    <Text style={styles.hourIcon}>
                      {weatherInfo(h.weatherCode, skyFor(h.weatherCode, h.time) === 'night').icon}
                    </Text>
                    <Text style={[styles.hourRain, (rain ?? 0) < 20 && styles.hourRainLow]}>
                      💧{rain === null ? '–' : `${rain}%`}
                    </Text>
                    <Text style={styles.hourTemp}>{h.temperatureC === null ? '–' : `${Math.round(h.temperatureC)}°`}</Text>
                    <Text style={styles.hourSmall}>
                      {h.precipitationMm === null ? '– mm' : `${fmtNum(h.precipitationMm)} mm`}
                    </Text>
                    <Text style={styles.hourSmall}>💨{h.windKmh === null ? '–' : Math.round(h.windKmh)}</Text>
                    {h.flags.length > 0 ? <Text style={styles.hourFlag}>⚠️</Text> : null}
                  </View>
                </React.Fragment>
              );
            })}
          </ScrollView>
          <Text style={styles.rainNote}>
            💧 = khả năng có mưa trong giờ đó (xác suất), không phải thời lượng. mm = lượng mưa dự báo, 💨 = gió
            (km/h). ⚠️ = vượt ngưỡng thời tiết, xem mục bên dưới.
          </Text>
        </Glass>
      </FadeIn>

      <WeatherFlags weather={w} />

      <FadeIn delay={280}>
        <Glass>
          <SectionTitle icon="📅">Dự báo 7 ngày (°C)</SectionTitle>
          <DailyList weather={w} />
          <Text style={styles.issued}>
            Chạm vào từng ngày để xem chi tiết. Dự báo {w.source} (dữ liệu mô hình), phát hành {vnTime(w.fetchedAt)}{' '}
            {vnDay(w.fetchedAt)}. 💧 = khả năng mưa cao nhất trong ngày; ↑↓ = giờ mặt trời mọc, lặn.
          </Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={400}>
        <View style={styles.tiles}>
          <Tile icon="💧" title="Độ ẩm" value={orNoData(w.current.humidityPct, '%')}>
            {w.current.humidityPct !== null ? (
              <Meter ratio={w.current.humidityPct / 100} ramp="linear-gradient(90deg, #8FD3FF, #3B82F6)" />
            ) : null}
            {dew !== null ? (
              <Text style={styles.tileNote}>Điểm sương khoảng {Math.round(dew)}°C (tính từ nhiệt độ và độ ẩm)</Text>
            ) : null}
          </Tile>
          <Tile icon="🌬️" title="Gió" value={orNoData(w.current.windKmh, ' km/h')}>
            {w.current.windDirectionDeg !== null ? (
              <>
                <Compass deg={w.current.windDirectionDeg} />
                <Text style={styles.tileNote}>
                  Gió {windFrom(w.current.windDirectionDeg)} ({Math.round(w.current.windDirectionDeg)}°)
                </Text>
              </>
            ) : (
              <Text style={styles.tileNote}>Hướng gió: {NO_DATA}</Text>
            )}
          </Tile>
          <Tile icon="🔆" title="Chỉ số UV" value={orNoData(w.current.uvIndex)}>
            {w.current.uvIndex !== null ? <Meter ratio={w.current.uvIndex / 11} ramp={uvRamp} marker /> : null}
            <Text style={styles.tileNote}>{uvLabel(w.current.uvIndex)}</Text>
          </Tile>
          <Tile icon="🌧️" title="Lượng mưa" value={orNoData(w.current.precipitationMm, ' mm')}>
            <Text style={styles.tileNote}>
              Hôm nay dự kiến {today && today.precipitationMm !== null ? `${today.precipitationMm} mm` : NO_DATA.toLowerCase()}
            </Text>
          </Tile>
        </View>
      </FadeIn>

      <FadeIn delay={500}>
        <Glass>
          <SectionTitle icon="🧭">Đời sống & Nồm ẩm Hà Nội</SectionTitle>
          {insights.map((it, idx) => (
            <View key={it.id} style={[styles.insightRow, idx > 0 && styles.dayLine]}>
              <Text style={styles.insightIcon}>{it.icon}</Text>
              <View style={styles.insightMain}>
                <View style={styles.insightHead}>
                  <Text style={styles.insightTitle}>{it.title}</Text>
                  <Text style={[styles.insightLabel, { color: TONE_COLOR[it.tone] }]}>{it.label}</Text>
                </View>
                <Text style={styles.insightDetail}>{it.detail}</Text>
              </View>
            </View>
          ))}
          <Text style={styles.issued}>
            Gợi ý tham khảo tính từ dữ liệu mô hình {w.source}, cập nhật {vnTime(w.fetchedAt)}. Không thay thế tư vấn
            chuyên môn.
          </Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={600}>
        <OfficialWarningsCard />
      </FadeIn>
    </ScrollView>
  );
}

function BigTemp({ value }: { value: number | null }) {
  const shown = useCountUp(value === null ? null : Math.round(value), 900);
  if (value === null) {
    return <Text style={styles.tempMissing}>{NO_DATA}</Text>;
  }
  return <Text style={styles.temp}>{shown}°C</Text>;
}

function orNoData(v: number | null, unit = ''): string {
  return v === null ? NO_DATA : fmt(v, unit);
}

const TONE_COLOR: Record<InsightTone, string> = {
  good: pmColors.good,
  medium: pmColors.moderate,
  bad: pmColors.veryHigh,
  unknown: text.faint,
};

function DailyList({ weather }: { weather: Weather }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const mins = weather.daily.map(d => d.minC ?? 0);
  const maxs = weather.daily.map(d => d.maxC ?? 0);
  const lo = Math.min(...mins);
  const hi = Math.max(...maxs);
  const span = Math.max(1, hi - lo);
  return (
    <View>
      {weather.daily.map((d, i) => {
        const open = expanded === d.date;
        const info = weatherInfo(d.weatherCode);
        return (
          <View key={d.date} style={i > 0 && styles.dayLine}>
            <Pressable
              onPress={() => setExpanded(prev => (prev === d.date ? null : d.date))}
              accessibilityRole="button"
              accessibilityLabel={`Chi tiết thời tiết ${vnDay(d.date)}`}
              style={styles.day}>
              <View style={styles.dayNameBox}>
                <Text style={styles.dayName}>
                  {vnDay(d.date, true)}
                  {d.flags.length > 0 ? ' ⚠️' : ''}
                </Text>
                <Text style={styles.daySun}>
                  ↑{d.sunrise ? vnTime(d.sunrise) : '–'} ↓{d.sunset ? vnTime(d.sunset) : '–'}
                </Text>
              </View>
              <View style={styles.dayIconBox}>
                <Text style={styles.dayIcon}>{info.icon}</Text>
                <Text style={styles.dayRain}>
                  💧{d.precipitationProbMaxPct === null ? '–' : `${Math.round(d.precipitationProbMaxPct)}%`}
                </Text>
                {(d.precipitationMm ?? 0) > 0 ? <Text style={styles.dayRain}>{fmtNum(d.precipitationMm ?? 0)} mm</Text> : null}
              </View>
              <Text style={styles.dayMin}>{fmtDeg(d.minC)}</Text>
              <RangeBar left={((d.minC ?? lo) - lo) / span} right={((d.maxC ?? hi) - lo) / span} index={i} />
              <Text style={styles.dayMax}>{fmtDeg(d.maxC)}</Text>
            </Pressable>
            {open ? (
              <View style={styles.dayDetail}>
                <Text style={styles.dayDetailTitle}>
                  {vnDay(d.date)} · {info.label}
                </Text>
                <Text style={styles.dayDetailText}>
                  Nhiệt độ: {fmtDegC(d.minC)} – {fmtDegC(d.maxC)} · Khả năng mưa tối đa:{' '}
                  {d.precipitationProbMaxPct === null ? NO_DATA : `${Math.round(d.precipitationProbMaxPct)}%`} · Tổng mưa:{' '}
                  {d.precipitationMm === null ? NO_DATA : `${fmtNum(d.precipitationMm)} mm`}
                </Text>
                <Text style={styles.dayDetailText}>
                  Mặt trời mọc: {d.sunrise ? vnTime(d.sunrise) : NO_DATA} · Lặn: {d.sunset ? vnTime(d.sunset) : NO_DATA}
                </Text>
                {d.flags.map((f, idx) => (
                  <Text key={`${f.code}-${idx}`} style={styles.dayDetailFlag}>
                    ⚠️ {f.label} (ngưỡng {f.threshold})
                  </Text>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** Vietnamese number with one decimal: 1.25 -> "1,3", 2 -> "2". */
export function fmtNum(v: number): string {
  const r = Math.round(v * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace('.', ',');
}

/** Flagged hours and days, grouped by phenomenon (US5.3). Hidden when nothing is flagged. */
export function collectFlags(w: Weather): Array<{ flag: WeatherFlag; when: string }> {
  const out: Array<{ flag: WeatherFlag; when: string }> = [];
  const seenHour = new Set<string>();
  for (const h of w.hourly) {
    for (const f of h.flags) {
      if (!seenHour.has(f.code)) {
        seenHour.add(f.code);
        out.push({ flag: f, when: `từ ${vnTime(h.time)} ${vnDay(h.time)}` });
      }
    }
  }
  for (const d of w.daily) {
    for (const f of d.flags) {
      out.push({ flag: f, when: vnDay(d.date) });
    }
  }
  return out;
}

function WeatherFlags({ weather }: { weather: Weather }) {
  const items = collectFlags(weather);
  if (items.length === 0) {
    return null;
  }
  return (
    <FadeIn delay={220}>
      <Glass style={styles.flagCard}>
        <SectionTitle icon="⚠️">Thời tiết đáng chú ý</SectionTitle>
        {items.map((it, i) => (
          <View key={`${it.flag.code}-${i}`} style={styles.flagRow}>
            <Text style={styles.flagLabel}>{it.flag.label}</Text>
            <Text style={styles.flagMeta}>
              {it.when} · ngưỡng {it.flag.threshold}
            </Text>
          </View>
        ))}
        <Text style={styles.issued}>
          Theo dự báo của {weather.source}, phát hành {vnTime(weather.fetchedAt)} {vnDay(weather.fetchedAt)}. Không phải
          cảnh báo thiên tai chính thức.
        </Text>
      </Glass>
    </FadeIn>
  );
}

function RangeBar({ left, right, index }: { left: number; right: number; index: number }) {
  const grow = useGrow(300 + index * 60, 700);
  return (
    <View style={styles.rangeTrack}>
      <Animated.View
        style={[
          styles.rangeFill,
          {
            left: `${left * 100}%`,
            width: `${Math.max(0.08, right - left) * 100}%`,
            transform: [{ scaleX: grow }],
          },
        ]}
      />
    </View>
  );
}

function Tile({ icon, title, value, children }: { icon: string; title: string; value: string; children?: React.ReactNode }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileTitle}>
        {icon}  {title.toUpperCase()}
      </Text>
      <Text style={[styles.tileValue, value === NO_DATA && styles.tileValueMissing]}>{value}</Text>
      {children}
    </View>
  );
}

function Meter({ ratio, ramp, marker = false }: { ratio: number; ramp: string; marker?: boolean }) {
  const grow = useGrow(500, 900);
  const r = Math.max(0, Math.min(1, ratio));
  if (marker) {
    return (
      <View style={[styles.meter, { backgroundImage: ramp }]}>
        <Animated.View style={[styles.meterDot, { left: `${r * 92}%`, opacity: grow }]} />
      </View>
    );
  }
  return (
    <View style={styles.meter}>
      <Animated.View style={[styles.meterFill, { width: `${r * 100}%`, backgroundImage: ramp, transform: [{ scaleX: grow }] }]} />
    </View>
  );
}

function Compass({ deg }: { deg: number }) {
  const grow = useGrow(500, 1400);
  // deg is where the wind comes FROM; the arrow shows where it blows TO (deg + 180).
  // The glyph ➤ points East (90°) unrotated, so subtract 90: rotation = deg + 180 - 90.
  const rotate = grow.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${deg + 90}deg`] });
  return (
    <View style={styles.compass}>
      <Text style={[styles.cardinal, styles.north]}>B</Text>
      <Animated.Text style={[styles.arrow, { transform: [{ rotate }] }]}>➤</Animated.Text>
    </View>
  );
}

function uvLabel(uv: number | null): string {
  if (uv === null) {
    return '';
  }
  if (uv <= 2) {
    return 'Thấp';
  }
  if (uv <= 5) {
    return 'Trung bình';
  }
  if (uv <= 7) {
    return 'Cao';
  }
  return 'Rất cao, nên che chắn';
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  loading: { marginTop: 120 },
  errorBox: { marginTop: 120, paddingHorizontal: 16 },
  errorText: { color: '#fff', fontSize: 15, lineHeight: 22 },
  hero: { alignItems: 'center', paddingTop: 14, paddingBottom: 18 },
  topRow: { flexDirection: 'row', alignItems: 'center', width: '100%', paddingHorizontal: 16, marginBottom: 4 },
  topSide: { width: 40 },
  placeBtn: { flex: 1, alignItems: 'center' },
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
  place: { fontSize: 26, fontWeight: '500', color: text.primary, textAlign: 'center' },
  temp: {
    fontSize: 104,
    fontWeight: '200',
    color: text.primary,
    lineHeight: 112,
    marginLeft: 24,
    textShadowColor: 'rgba(0,0,0,0.18)',
    textShadowRadius: 14,
  },
  tempMissing: { fontSize: 28, fontWeight: '300', color: text.primary, marginVertical: 24 },
  condition: { fontSize: 20, fontWeight: '600', color: text.primary },
  hiLo: { fontSize: 15, color: text.secondary, marginTop: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10, marginBottom: 10 },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: glass.highlight,
    borderWidth: 1,
    borderColor: glass.border,
  },
  badgeStale: { backgroundColor: 'rgba(250,204,21,0.2)', borderColor: 'rgba(250,204,21,0.6)' },
  badgeText: { fontSize: 11, fontWeight: '600', color: text.secondary },
  staleNote: { fontSize: 12, color: text.secondary, marginBottom: 10, paddingHorizontal: 32, textAlign: 'center' },
  dayBreak: { alignItems: 'center', justifyContent: 'center', width: 52, marginHorizontal: 2 },
  dayBreakLine: { position: 'absolute', top: 8, bottom: 8, width: 1, backgroundColor: glass.border },
  dayBreakText: {
    fontSize: 10,
    fontWeight: '800',
    color: text.primary,
    backgroundColor: 'rgba(8,18,40,0.8)',
    paddingVertical: 2,
    paddingHorizontal: 4,
    borderRadius: 6,
  },
  hourDay: { fontSize: 10, fontWeight: '700', color: text.faint, marginBottom: 2 },
  hourRainLow: { opacity: 0.55 },
  rainNote: { fontSize: 11, color: text.faint, marginTop: 8, paddingHorizontal: 18 },
  noSidePad: { paddingHorizontal: 0 },
  padded: { paddingHorizontal: 18 },
  hours: { paddingHorizontal: 12 },
  hour: { alignItems: 'center', width: 62, paddingVertical: 10, borderRadius: 18, marginHorizontal: 2 },
  hourNow: { backgroundColor: glass.highlight, borderWidth: 1, borderColor: glass.border },
  hourTime: { fontSize: 13, fontWeight: '600', color: text.primary },
  hourIcon: { fontSize: 24, marginTop: 8 },
  hourRain: { fontSize: 11, fontWeight: '700', color: '#8FD3FF', height: 16, marginBottom: 2 },
  hourTemp: { fontSize: 19, fontWeight: '500', color: text.primary },
  day: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 8 },
  dayDetail: {
    backgroundColor: glass.highlight,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  dayDetailTitle: { fontSize: 13, fontWeight: '700', color: text.primary, marginBottom: 4 },
  dayDetailText: { fontSize: 12, lineHeight: 18, color: text.secondary },
  dayDetailFlag: { fontSize: 12, lineHeight: 18, color: pmColors.moderate, fontWeight: '600', marginTop: 4 },
  insightRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 10, gap: 12 },
  insightIcon: { fontSize: 22, marginTop: 2 },
  insightMain: { flex: 1 },
  insightHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  insightTitle: { fontSize: 14, fontWeight: '700', color: text.primary },
  insightLabel: { fontSize: 12, fontWeight: '800' },
  insightDetail: { fontSize: 12, lineHeight: 17, color: text.secondary, marginTop: 3 },
  dayLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: glass.border },
  dayNameBox: { width: 84 },
  dayName: { fontSize: 16, fontWeight: '600', color: text.primary },
  daySun: { fontSize: 10, color: text.faint, marginTop: 2 },
  hourSmall: { fontSize: 10, color: text.secondary, marginTop: 2 },
  hourFlag: { fontSize: 12, marginTop: 2 },
  issued: { fontSize: 11, color: text.faint, marginTop: 10, lineHeight: 16 },
  flagCard: { borderColor: 'rgba(250,204,21,0.6)' },
  flagRow: { paddingVertical: 6 },
  flagLabel: { fontSize: 15, fontWeight: '700', color: text.primary },
  flagMeta: { fontSize: 12, color: text.secondary, marginTop: 2 },
  dayIconBox: { width: 46, alignItems: 'center' },
  dayIcon: { fontSize: 22 },
  dayRain: { fontSize: 10, fontWeight: '700', color: '#8FD3FF' },
  dayMin: { width: 34, textAlign: 'right', fontSize: 16, color: text.faint },
  dayMax: { width: 34, fontSize: 16, fontWeight: '600', color: text.primary },
  rangeTrack: { flex: 1, height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.22)' },
  rangeFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 3, backgroundImage: tempRamp, transformOrigin: 'left' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 10 },
  tile: {
    width: '46%',
    flexGrow: 1,
    margin: 6,
    padding: 16,
    minHeight: 150,
    borderRadius: 24,
    backgroundColor: glass.bg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: glass.border,
    boxShadow: '0 8px 22px rgba(0,0,0,0.16)',
  },
  tileTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1, color: text.faint },
  tileValue: { fontSize: 30, fontWeight: '400', color: text.primary, marginTop: 8, marginBottom: 10 },
  tileValueMissing: { fontSize: 16, color: text.secondary },
  tileNote: { fontSize: 12, color: text.secondary, marginTop: 8 },
  meter: { height: 6, borderRadius: 3, backgroundColor: 'rgba(0,0,0,0.22)', justifyContent: 'center' },
  meterFill: { height: 6, borderRadius: 3, transformOrigin: 'left' },
  meterDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#fff',
    boxShadow: '0 1px 6px rgba(0,0,0,0.4)',
  },
  compass: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: glass.border,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardinal: { position: 'absolute', fontSize: 10, fontWeight: '800', color: text.faint },
  north: { top: 3 },
  arrow: { fontSize: 22, color: text.primary },
});
