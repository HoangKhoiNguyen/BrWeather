import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { SAMPLE_ONLY, checkAlertsNow, getAlerts, getSubscriptions, getWeather, saveSubscriptions } from '../api/client';
import type { AlertEvent, Subscription, Weather } from '../api/types';
import { FadeIn, PressScale, Pulse } from '../components/anim';
import { PushCard } from '../components/PushCard';
import { Chip, Glass, SampleBanner, SectionTitle, vnDay, vnTime } from '../components/ui';
import { useLocation } from '../location';
import { glass, pm25Level, pmColors, text, vnHourOf } from '../theme';
import { isInQuietHours, stepQuietHour, useQuietHours } from '../utils/quietHours';
import { collectFlags } from './WeatherScreen';

const THRESHOLDS = [25, 50, 80, 150];
export const MIN_THRESHOLD = 5;
export const MAX_THRESHOLD = 500;
const TRACK = { false: 'rgba(255,255,255,0.25)', true: pmColors.good };
export const MAX_WATCHED = 5;

export function clampThreshold(value: number): number {
  return Math.max(MIN_THRESHOLD, Math.min(MAX_THRESHOLD, Math.round(value)));
}

/** Add the place being viewed as a watched place, unless it is already watched or the list is full. */
export function addWatched(list: Subscription[], p: { label: string; lat: number; lon: number }): Subscription[] {
  const same = (s: Subscription) => Math.abs(s.lat - p.lat) < 1e-5 && Math.abs(s.lon - p.lon) < 1e-5;
  if (list.some(same) || list.length >= MAX_WATCHED) {
    return list;
  }
  return [...list, { id: null, label: p.label.slice(0, 40), lat: p.lat, lon: p.lon, pm25Threshold: 50, useForecast: true, enabled: true }];
}

/** US7.1: watched places with a PM2.5 threshold, and the alerts raised for them (no login, anonymous id). */
export default function AlertsScreen() {
  const { place } = useLocation();
  const quiet = useQuietHours();
  const [subs, setSubs] = useState<Subscription[] | null>(null);
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [weather, setWeather] = useState<Weather | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkMsg, setCheckMsg] = useState<string | null>(null);

  const loadAlerts = useCallback(() => getAlerts().then(setAlerts, () => setError(true)), []);
  const loadWeather = useCallback(
    () => getWeather(place.lat, place.lon).then(setWeather, () => setWeather(null)),
    [place],
  );

  useEffect(() => {
    getSubscriptions().then(setSubs, () => {
      setSubs([]);
      setError(true);
    });
    loadAlerts();
    loadWeather();
  }, [loadAlerts, loadWeather]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([
      getSubscriptions().then(setSubs, () => setError(true)),
      loadAlerts(),
      loadWeather(),
    ]);
    setRefreshing(false);
  };

  // Every change is saved right away; the server answers with the stored list (new entries get their id)
  const save = (next: Subscription[]) => {
    setSubs(next);
    setSaving(true);
    setError(false);
    saveSubscriptions(next)
      .then(setSubs, () => setError(true))
      .finally(() => setSaving(false));
  };

  const update = (i: number, patch: Partial<Subscription>) =>
    subs && save(subs.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  const checkNow = () => {
    setCheckMsg('Đang kiểm tra…');
    checkAlertsNow().then(
      r => {
        setCheckMsg(r.sent > 0 ? `Có ${r.sent} cảnh báo mới.` : 'Hiện chưa có địa điểm nào vượt ngưỡng.');
        loadAlerts();
      },
      () => setCheckMsg('Không kiểm tra được, thử lại sau.'),
    );
  };

  const weatherFlags = weather ? collectFlags(weather) : [];
  const inQuietNow = isInQuietHours(vnHourOf(new Date().toISOString()), quiet.config);
  const fmtH = (h: number) => `${String(h).padStart(2, '0')}:00`;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={['#1F6FD1']} />}>
      <FadeIn style={styles.header}>
        <Text style={styles.title}>Cảnh báo</Text>
        <Text style={styles.subtitle}>Báo trong app khi PM2.5 vượt ngưỡng bạn đặt, hoặc dự báo 6 giờ tới sắp vượt</Text>
        <SampleBanner sample={SAMPLE_ONLY.alerts} />
      </FadeIn>

      {error ? (
        <Glass>
          <Text style={styles.body}>Không kết nối được máy chủ. Thay đổi có thể chưa được lưu.</Text>
        </Glass>
      ) : null}
      {subs === null ? <ActivityIndicator color="#fff" style={styles.loading} /> : null}

      {subs?.map((s, i) => (
        <FadeIn key={s.id ?? `new-${i}`} delay={80 + i * 100}>
          <Glass style={!s.enabled && styles.dim}>
            <View style={styles.head}>
              <View style={styles.headLeft}>
                {s.enabled ? <Pulse color={pmColors.good} /> : <View style={styles.offDot} />}
                <Text style={styles.label} numberOfLines={1}>
                  {s.label}
                </Text>
              </View>
              <Switch
                accessibilityLabel={`Bật theo dõi ${s.label}`}
                value={s.enabled}
                onValueChange={enabled => {
                  update(i, { enabled });
                }}
                trackColor={TRACK}
                thumbColor="#FFFFFF"
              />
            </View>
            <Text style={styles.meta}>Ngưỡng PM2.5 (µg/m³ · từ 5 đến 500)</Text>
            <View style={styles.chips}>
              {THRESHOLDS.map(t => (
                <Chip
                  key={t}
                  label={`${t} · ${pm25Level(t + 0.1).label}`}
                  selected={t === s.pm25Threshold}
                  onPress={() => update(i, { pm25Threshold: t })}
                />
              ))}
            </View>
            <View style={styles.thresholdStepper}>
              <PressScale
                onPress={() => update(i, { pm25Threshold: clampThreshold(s.pm25Threshold - 5) })}
                accessibilityLabel={`Giảm ngưỡng ${s.label} 5 microgam`}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>−5</Text>
              </PressScale>
              <View style={styles.thresholdBadge}>
                <Text style={[styles.thresholdVal, { color: pm25Level(s.pm25Threshold + 0.1).color }]}>
                  {s.pm25Threshold} µg/m³
                </Text>
                <Text style={styles.thresholdLvl}>Vượt mức → {pm25Level(s.pm25Threshold + 0.1).label}</Text>
              </View>
              <PressScale
                onPress={() => update(i, { pm25Threshold: clampThreshold(s.pm25Threshold + 5) })}
                accessibilityLabel={`Tăng ngưỡng ${s.label} 5 microgam`}
                style={styles.stepBtn}>
                <Text style={styles.stepText}>+5</Text>
              </PressScale>
            </View>
            <View style={styles.head}>
              <Text style={styles.body}>🔮 Cảnh báo sớm theo dự báo</Text>
              <Switch
                accessibilityLabel={`Cảnh báo sớm ${s.label}`}
                value={s.useForecast}
                onValueChange={useForecast => {
                  update(i, { useForecast });
                }}
                trackColor={TRACK}
                thumbColor="#FFFFFF"
              />
            </View>
            <PressScale
              onPress={() => save(subs.filter((_, k) => k !== i))}
              accessibilityLabel={`Bỏ theo dõi ${s.label}`}
              style={styles.removeBtn}>
              <Text style={styles.removeText}>Bỏ theo dõi và xóa dữ liệu của địa điểm này</Text>
            </PressScale>
          </Glass>
        </FadeIn>
      ))}

      {subs ? (
        <FadeIn delay={200}>
          <Glass>
            <PressScale
              onPress={() => save(addWatched(subs, place))}
              accessibilityLabel="Theo dõi địa điểm đang xem"
              style={styles.addBtn}>
              <Text style={styles.addText}>＋ Theo dõi “{place.label}”</Text>
            </PressScale>
            <Text style={styles.note}>
              {subs.length >= MAX_WATCHED
                ? `Đã đủ ${MAX_WATCHED} địa điểm theo dõi.`
                : 'Đổi địa điểm ở tab Không khí để thêm nơi khác. Không cần đăng nhập; app chỉ dùng một mã ẩn danh.'}
              {saving ? ' Đang lưu…' : ''}
            </Text>
          </Glass>
        </FadeIn>
      ) : null}

      <FadeIn delay={250}>
        <PushCard />
      </FadeIn>

      <FadeIn delay={270}>
        <Glass>
          <View style={styles.head}>
            <SectionTitle icon="🌙">Giờ yên lặng</SectionTitle>
            <Switch
              accessibilityLabel="Bật giờ yên lặng"
              value={quiet.config.enabled}
              onValueChange={enabled => quiet.update({ enabled })}
              trackColor={TRACK}
              thumbColor="#FFFFFF"
            />
          </View>
          <Text style={styles.body}>
            {quiet.config.enabled
              ? `Đang bật (${fmtH(quiet.config.startHour)} – ${fmtH(quiet.config.endHour)} giờ VN)${inQuietNow ? ' · đang trong giờ yên lặng' : ''}.`
              : 'Tắt. Bật để đánh dấu khung giờ không muốn bị làm phiền vào ban đêm.'}
          </Text>
          {quiet.config.enabled ? (
            <View style={styles.quietBox}>
              <View style={styles.quietRow}>
                <Text style={styles.quietLabel}>Bắt đầu</Text>
                <View style={styles.quietStepper}>
                  <PressScale
                    onPress={() => quiet.update({ startHour: stepQuietHour(quiet.config.startHour, -1) })}
                    accessibilityLabel="Giảm giờ bắt đầu yên lặng"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>−</Text>
                  </PressScale>
                  <Text style={styles.quietVal}>{fmtH(quiet.config.startHour)}</Text>
                  <PressScale
                    onPress={() => quiet.update({ startHour: stepQuietHour(quiet.config.startHour, 1) })}
                    accessibilityLabel="Tăng giờ bắt đầu yên lặng"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>+</Text>
                  </PressScale>
                </View>
              </View>
              <View style={styles.quietRow}>
                <Text style={styles.quietLabel}>Kết thúc</Text>
                <View style={styles.quietStepper}>
                  <PressScale
                    onPress={() => quiet.update({ endHour: stepQuietHour(quiet.config.endHour, -1) })}
                    accessibilityLabel="Giảm giờ kết thúc yên lặng"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>−</Text>
                  </PressScale>
                  <Text style={styles.quietVal}>{fmtH(quiet.config.endHour)}</Text>
                  <PressScale
                    onPress={() => quiet.update({ endHour: stepQuietHour(quiet.config.endHour, 1) })}
                    accessibilityLabel="Tăng giờ kết thúc yên lặng"
                    style={styles.stepBtn}>
                    <Text style={styles.stepText}>+</Text>
                  </PressScale>
                </View>
              </View>
            </View>
          ) : null}
          <Text style={styles.note}>Cài đặt lưu trên điện thoại này.</Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={290}>
        <Glass style={weatherFlags.length > 0 && styles.weatherAlertCard}>
          <SectionTitle icon="⛈️">{`Thời tiết vượt ngưỡng (${place.label})`}</SectionTitle>
          {weatherFlags.length === 0 ? (
            <Text style={styles.note}>Chưa ghi nhận mốc thời tiết vượt ngưỡng (nắng nóng, mưa lớn, gió mạnh, rét đậm) trong dự báo hiện tại.</Text>
          ) : (
            weatherFlags.map((it, idx) => (
              <View key={`${it.flag.code}-${idx}`} style={styles.weatherFlagRow}>
                <Text style={styles.weatherFlagLabel}>⚠️ {it.flag.label}</Text>
                <Text style={styles.note}>
                  {it.when} · ngưỡng {it.flag.threshold}
                </Text>
              </View>
            ))
          )}
          {weather ? (
            <Text style={styles.note}>
              Theo dự báo {weather.source}, phát hành {vnTime(weather.fetchedAt)} {vnDay(weather.fetchedAt)}. Không phải cảnh báo thiên tai chính thức.
            </Text>
          ) : null}
        </Glass>
      </FadeIn>

      <FadeIn delay={320}>
        <Glass>
          <View style={styles.head}>
            <SectionTitle icon="🔔">Cảnh báo 7 ngày qua</SectionTitle>
            <PressScale onPress={checkNow} accessibilityLabel="Kiểm tra ngay" style={styles.checkBtn}>
              <Text style={styles.checkText}>Kiểm tra ngay</Text>
            </PressScale>
          </View>
          {checkMsg ? <Text style={styles.note}>{checkMsg}</Text> : null}
          {alerts.length === 0 ? <Text style={styles.note}>Chưa có cảnh báo nào.</Text> : null}
          {alerts.map((a, i) => (
            <View key={a.id} style={styles.event}>
              <View style={styles.timeline}>
                <View style={[styles.eventDot, { backgroundColor: pm25Level(a.value).color }]} />
                {i < alerts.length - 1 ? <View style={styles.line} /> : null}
              </View>
              <View style={styles.eventBody}>
                <Text style={styles.meta}>
                  {vnDay(a.time)} · {vnTime(a.time)} · {a.label}
                  {a.kind === 'forecast' ? ' · theo dự báo' : ''}
                </Text>
                <Text style={styles.body}>{a.reason}</Text>
              </View>
            </View>
          ))}
          <Text style={styles.note}>Máy chủ kiểm tra mỗi giờ; cùng một địa điểm chỉ báo lại sau ít nhất 60 phút.</Text>
        </Glass>
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  header: { alignItems: 'center', paddingTop: 18, paddingBottom: 6, paddingHorizontal: 20 },
  title: { fontSize: 28, fontWeight: '700', color: text.primary },
  subtitle: { fontSize: 14, color: text.secondary, marginTop: 4, marginBottom: 12, textAlign: 'center' },
  loading: { marginTop: 40 },
  dim: { opacity: 0.7 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  headLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  offDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: pmColors.none },
  label: { fontSize: 18, fontWeight: '700', color: text.primary, flexShrink: 1 },
  meta: { fontSize: 12, color: text.faint, marginTop: 10, marginBottom: 8 },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 8 },
  body: { fontSize: 14, lineHeight: 21, color: text.primary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 },
  thresholdStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    marginBottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 14,
    backgroundColor: glass.highlight,
    borderWidth: 1,
    borderColor: glass.border,
  },
  stepBtn: {
    minWidth: 42,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  stepText: { fontSize: 13, fontWeight: '800', color: text.primary },
  thresholdBadge: { alignItems: 'center' },
  thresholdVal: { fontSize: 16, fontWeight: '800' },
  thresholdLvl: { fontSize: 11, color: text.secondary, marginTop: 1 },
  removeBtn: { marginTop: 10, alignSelf: 'flex-start' },
  removeText: { fontSize: 12, color: text.secondary, textDecorationLine: 'underline' },
  addBtn: { paddingVertical: 12, borderRadius: 14, alignItems: 'center', backgroundColor: '#FFFFFF' },
  addText: { fontSize: 15, fontWeight: '800', color: text.dark },
  checkBtn: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999, borderWidth: 1, borderColor: glass.border },
  checkText: { fontSize: 12, fontWeight: '700', color: text.primary },
  event: { flexDirection: 'row', gap: 12 },
  timeline: { alignItems: 'center', width: 14 },
  eventDot: { width: 12, height: 12, borderRadius: 6, marginTop: 14, borderWidth: 2, borderColor: glass.border },
  line: { flex: 1, width: 2, backgroundColor: glass.border, marginTop: 4 },
  eventBody: { flex: 1, paddingBottom: 12 },
  quietBox: { marginTop: 10, gap: 8 },
  quietRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quietLabel: { fontSize: 13, color: text.secondary },
  quietStepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quietVal: { minWidth: 56, textAlign: 'center', fontSize: 14, fontWeight: '700', color: text.primary },
  weatherAlertCard: { borderColor: 'rgba(250,204,21,0.55)' },
  weatherFlagRow: { paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.border },
  weatherFlagLabel: { fontSize: 14, fontWeight: '700', color: text.primary },
});
