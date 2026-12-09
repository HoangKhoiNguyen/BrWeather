import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { getRouteConditions, getStations } from '../api/client';
import type { RouteConditions, RoutePlace, RoutePoint, RouteRequest, StationSummary } from '../api/types';
import { FadeIn, PressScale } from '../components/anim';
import { MapPinPicker, PIN_COLORS } from '../components/MapPinPicker';
import { RouteMap } from '../components/RouteMap';
import { Chip, Glass, SectionTitle, vnDay, vnTime, weatherInfo } from '../components/ui';
import { DEFAULT_PLACE, DISTRICTS, distanceKm, useLocation, useSavedPlaces } from '../location';
import { glass, pm25Level, pmColors, text } from '../theme';
import { MAX_SAVED_COMMUTES, useSavedCommutes } from '../utils/commutes';
import type { SavedCommute } from '../utils/commutes';
import { coordLabel, reverseGeocode, searchHanoiPlaces } from '../utils/geocode';
import type { GeoCandidate } from '../utils/geocode';

type VehicleId = 'motorbike' | 'car' | 'cycling' | 'walking' | 'other';

const VEHICLES: Array<{ id: VehicleId; apiProfile: RouteRequest['profile']; label: string }> = [
  { id: 'motorbike', apiProfile: 'driving', label: '🛵 Xe máy' },
  { id: 'car', apiProfile: 'driving', label: '🚗 Ô tô' },
  { id: 'cycling', apiProfile: 'cycling', label: '🚲 Xe đạp' },
  { id: 'walking', apiProfile: 'walking', label: '🚶 Đi bộ' },
  { id: 'other', apiProfile: 'driving', label: '🚌 Khác' },
];

function vehicleFor(id: string | undefined, profile: RouteRequest['profile']) {
  return VEHICLES.find(v => v.id === id) ?? VEHICLES.find(v => v.apiProfile === profile) ?? VEHICLES[0];
}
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

/**
 * Display PM2.5 at a route point: prefers forecast, then fresh reading, then falls back to the station's
 * last-known ("stale") reading so the user still sees real data clearly labelled with its measured time.
 */
export function displayPm25AtPoint(p: RoutePoint): {
  value: number | null;
  kind: 'forecast' | 'observed' | 'stale' | 'missing';
} {
  if (p.air.forecastAtPass !== null) {
    return { value: p.air.forecastAtPass, kind: 'forecast' };
  }
  if (p.air.value !== null) {
    return { value: p.air.value, kind: p.air.status === 'ok' ? 'observed' : 'stale' };
  }
  return { value: null, kind: 'missing' };
}

/**
 * If the backend picked a station that currently has no PM2.5 reading (e.g. a sensor offline),
 * fill that point with the nearest station from /stations that actually has a real reading (prefers ok, then stale).
 */
export function fillMissingRouteAir(result: RouteConditions, stations: StationSummary[]): RouteConditions {
  const withReading = stations.filter(s => s.latest.pm25 !== null);
  if (withReading.length === 0) {
    return result;
  }
  const pickFor = (lat: number, lon: number) => {
    const ranked = withReading
      .map(s => ({ s, km: Math.round(distanceKm(lat, lon, s.lat, s.lon) * 10) / 10 }))
      .sort((a, b) => a.km - b.km);
    return ranked.find(x => x.s.latest.status === 'ok') ?? ranked[0];
  };
  return {
    ...result,
    points: result.points.map(p => {
      if (p.air.forecastAtPass !== null || p.air.value !== null) {
        return p;
      }
      const best = pickFor(p.lat, p.lon);
      return {
        ...p,
        air: {
          stationId: best.s.id,
          stationName: best.s.name,
          distanceKm: best.km,
          value: best.s.latest.pm25,
          measuredAt: best.s.latest.measuredAt,
          status: best.s.latest.status,
          forecastAtPass: null,
        },
      };
    }),
  };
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
  const commutes = useSavedCommutes();
  const choices: RoutePlace[] = [
    { label: place.label, lat: place.lat, lon: place.lon },
    ...saved.places.map(p => ({ label: `⭐ ${p.name}`, lat: p.lat, lon: p.lon })),
    ...[DEFAULT_PLACE, ...DISTRICTS].map(d => ({ label: d.label, lat: d.lat, lon: d.lon })),
  ].filter((c, i, all) => all.findIndex(x => x.label === c.label && x.lat === c.lat) === i);

  const [from, setFrom] = useState<RoutePlace>(choices[0]);
  const [to, setTo] = useState<RoutePlace>(choices.find(c => c.label !== choices[0].label) ?? choices[0]);
  const [vehicle, setVehicle] = useState<VehicleId>('motorbike');
  const currentVehicle = VEHICLES.find(v => v.id === vehicle) ?? VEHICLES[0];
  const [departIn, setDepartIn] = useState(0);
  const [windowIndex, setWindowIndex] = useState(0);
  const [result, setResult] = useState<RouteConditions | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [commuteName, setCommuteName] = useState('');
  const [commuteErr, setCommuteErr] = useState<string | null>(null);
  const [pickerMode, setPickerMode] = useState<'none' | 'map' | 'search'>('none');
  const [targetEnd, setTargetEnd] = useState<'from' | 'to'>('from');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<GeoCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  const applyCustomPlace = (which: 'from' | 'to', placeObj: RoutePlace) => {
    if (which === 'from') {
      setFrom(placeObj);
    } else {
      setTo(placeObj);
    }
  };

  const handleMapPick = (lat: number, lon: number) => {
    const which = targetEnd;
    const initial: RoutePlace = {
      label: coordLabel(which === 'from' ? 'Điểm A' : 'Điểm B', lat, lon),
      lat,
      lon,
    };
    applyCustomPlace(which, initial);
    reverseGeocode(lat, lon).then(name => {
      if (name) {
        applyCustomPlace(which, { label: name, lat, lon });
      }
    });
  };

  const runSearch = () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchErr('Nhập ít nhất 2 ký tự (ví dụ: Hồ Gươm, Bách Khoa).');
      return;
    }
    setSearching(true);
    setSearchErr(null);
    searchHanoiPlaces(q).then(
      rows => {
        setSearchResults(rows);
        if (rows.length === 0) {
          setSearchErr('Không tìm thấy địa điểm phù hợp ở Hà Nội.');
        }
        setSearching(false);
      },
      () => {
        setSearchErr('Không tìm kiếm được lúc này. Hãy thử chấm trực tiếp trên bản đồ.');
        setSearching(false);
      },
    );
  };

  const runFor = (f: RoutePlace, t: RoutePlace, p: RouteRequest['profile']) => {
    const w = WINDOWS[windowIndex];
    setState('loading');
    setResult(null);
    getRouteConditions({
      from: f,
      to: t,
      profile: p,
      departAt: departAfter(departIn),
      windowStartHour: w?.start ?? null,
      windowEndHour: w?.end ?? null,
    }).then(
      async r => {
        const hasMissingAir = r.points.some(pt => pt.air.forecastAtPass === null && pt.air.value === null);
        if (hasMissingAir) {
          try {
            const stations = await getStations(f.lat, f.lon);
            setResult(fillMissingRouteAir(r, stations));
          } catch {
            setResult(r);
          }
        } else {
          setResult(r);
        }
        setState('idle');
      },
      () => setState('error'),
    );
  };

  const run = () => runFor(from, to, currentVehicle.apiProfile);

  const swap = () => {
    setFrom(to);
    setTo(from);
  };

  const saveCommute = () => {
    try {
      commutes.add({ name: commuteName, from, to, profile: currentVehicle.apiProfile, vehicle });
      setCommuteName('');
      setCommuteErr(null);
    } catch (e) {
      setCommuteErr((e as Error).message);
    }
  };

  const openCommute = (c: SavedCommute) => {
    const v = vehicleFor(c.vehicle, c.profile);
    setFrom(c.from);
    setTo(c.to);
    setVehicle(v.id);
    runFor(c.from, c.to, c.profile);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.header}>
        <Text style={styles.title}>Đường đi</Text>
        <Text style={styles.subtitle}>Thời tiết, bụi mịn và bất thường tại vài điểm trên tuyến</Text>
      </FadeIn>

      <FadeIn delay={60}>
        <Glass>
          <SectionTitle icon="⭐">Tuyến đi quen thuộc</SectionTitle>
          {commutes.commutes.length === 0 ? (
            <Text style={styles.note}>Chưa lưu tuyến nào. Chọn Điểm đi → Điểm đến bên dưới rồi lưu để xem 1 chạm.</Text>
          ) : (
            commutes.commutes.map(c => (
              <View key={c.id} style={styles.commuteRow}>
                <PressScale
                  onPress={() => openCommute(c)}
                  accessibilityLabel={`Xem tuyến ${c.name}`}
                  style={styles.commuteMain}>
                  <Text style={styles.commuteTitle}>{c.name}</Text>
                  <Text style={styles.commuteSub}>
                    {c.from.label} → {c.to.label} · {vehicleFor(c.vehicle, c.profile).label}
                  </Text>
                </PressScale>
                <PressScale
                  onPress={() => commutes.remove(c.id)}
                  accessibilityLabel={`Xóa tuyến ${c.name}`}
                  style={styles.commuteDel}>
                  <Text style={styles.commuteDelText}>✕</Text>
                </PressScale>
              </View>
            ))
          )}
          <View style={styles.saveRow}>
            <TextInput
              value={commuteName}
              onChangeText={setCommuteName}
              placeholder="Vui lòng nhập tên tuyến đường"
              placeholderTextColor={text.faint}
              maxLength={30}
              style={styles.input}
              accessibilityLabel="Tên tuyến đường cần lưu"
            />
            <PressScale onPress={saveCommute} accessibilityLabel="Lưu tuyến hiện tại" style={styles.saveBtn}>
              <Text style={styles.saveText}>Lưu</Text>
            </PressScale>
          </View>
          <Text style={styles.note}>
            {commuteErr ?? `Lưu tối đa ${MAX_SAVED_COMMUTES} tuyến. Các tuyến lưu sẽ được đồng bộ trên thiết bị của bạn.`}
          </Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={100}>
        <Glass>
          <View style={styles.sectionRow}>
            <SectionTitle icon="🟢">Điểm đi</SectionTitle>
            <PressScale onPress={swap} accessibilityLabel="Đảo điểm đi và điểm đến" style={styles.swapBtn}>
              <Text style={styles.swapText}>⇄ Đảo chiều</Text>
            </PressScale>
          </View>
          <Text style={styles.selectedPlace} numberOfLines={1}>
            Đang chọn: {from.label}
          </Text>
          <PlacePicker value={from} onChange={setFrom} choices={choices} />
          <View style={styles.gap} />
          <SectionTitle icon="🔴">Điểm đến</SectionTitle>
          <Text style={styles.selectedPlace} numberOfLines={1}>
            Đang chọn: {to.label}
          </Text>
          <PlacePicker value={to} onChange={setTo} choices={choices} />

          <View style={styles.customDivider}>
            <SectionTitle icon="🗺️">Tuỳ chọn</SectionTitle>
            <View style={styles.customTools}>
              <Chip
                label="📍 Chấm trên bản đồ"
                selected={pickerMode === 'map'}
                onPress={() => setPickerMode(m => (m === 'map' ? 'none' : 'map'))}
              />
              <Chip
                label="🔍 Tìm địa chỉ"
                selected={pickerMode === 'search'}
                onPress={() => setPickerMode(m => (m === 'search' ? 'none' : 'search'))}
              />
            </View>
          </View>

          {pickerMode !== 'none' ? (
            <View style={styles.pickerPanel}>
              <View style={styles.chips}>
                <Chip
                  label="🟢 Đặt Điểm đi"
                  selected={targetEnd === 'from'}
                  onPress={() => setTargetEnd('from')}
                />
                <Chip
                  label="🔴 Đặt Điểm đến"
                  selected={targetEnd === 'to'}
                  onPress={() => setTargetEnd('to')}
                />
              </View>

              {pickerMode === 'map' ? (
                <MapPinPicker
                  pins={[
                    { id: 'pick-a', badge: 'A', color: PIN_COLORS.from, lat: from.lat, lon: from.lon, label: from.label },
                    { id: 'pick-b', badge: 'B', color: PIN_COLORS.to, lat: to.lat, lon: to.lon, label: to.label },
                  ]}
                  onPick={handleMapPick}
                  hint={
                    targetEnd === 'from'
                      ? 'Chạm bất kỳ vị trí nào trên bản đồ để đặt Điểm đi (A). Nguồn bản đồ: OpenStreetMap.'
                      : 'Chạm bất kỳ vị trí nào trên bản đồ để đặt Điểm đến (B). Nguồn bản đồ: OpenStreetMap.'
                  }
                />
              ) : (
                <View>
                  <View style={styles.saveRow}>
                    <TextInput
                      value={searchQuery}
                      onChangeText={setSearchQuery}
                      onSubmitEditing={runSearch}
                      returnKeyType="search"
                      placeholder="Tìm địa chỉ Hà Nội (vd: Hồ Gươm, Keangnam)"
                      placeholderTextColor={text.faint}
                      style={styles.input}
                      accessibilityLabel="Tìm địa chỉ Hà Nội"
                    />
                    <PressScale onPress={runSearch} accessibilityLabel="Tìm kiếm địa chỉ" style={styles.saveBtn}>
                      {searching ? <ActivityIndicator color="#0B1530" size="small" /> : <Text style={styles.saveText}>Tìm</Text>}
                    </PressScale>
                  </View>
                  {searchErr ? <Text style={styles.note}>{searchErr}</Text> : null}
                  {searchResults.map((r, idx) => (
                    <PressScale
                      key={`${r.lat},${r.lon}-${idx}`}
                      onPress={() => {
                        applyCustomPlace(targetEnd, { label: r.label, lat: r.lat, lon: r.lon });
                        setSearchResults([]);
                        setSearchQuery('');
                      }}
                      style={styles.searchResultRow}>
                      <Text style={styles.commuteTitle}>{r.label}</Text>
                      <Text style={styles.commuteSub} numberOfLines={1}>
                        {r.subtitle}
                      </Text>
                    </PressScale>
                  ))}
                  <Text style={styles.note}>Tìm kiếm địa chỉ qua OpenStreetMap Nominatim (khu vực Hà Nội).</Text>
                </View>
              )}
            </View>
          ) : null}

          <View style={styles.gap} />
          <SectionTitle icon="🧭">Phương tiện</SectionTitle>
          <View style={styles.chips}>
            {VEHICLES.map(v => (
              <Chip key={v.id} label={v.label} selected={vehicle === v.id} onPress={() => setVehicle(v.id)} />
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
            <RouteMap data={result} />
          </FadeIn>

          <FadeIn delay={50}>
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
            const pmInfo = displayPm25AtPoint(p);
            const pm = pmInfo.value;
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
                    PM2.5{' '}
                    {pm === null
                      ? 'không có dữ liệu'
                      : `${Math.round(pm)} µg/m³ (${pm25Level(pm).label.toLowerCase()}${
                          pmInfo.kind === 'stale' ? ' · dữ liệu cũ' : ''
                        })`}
                  </Text>
                  <Text style={styles.note}>
                    {p.air.stationName
                      ? `Trạm ${p.air.stationName}, cách ${p.air.distanceKm} km · ${
                          pmInfo.kind === 'forecast'
                            ? 'dự báo lúc đi qua'
                            : pmInfo.kind === 'stale'
                              ? `lần đo gần nhất${p.air.measuredAt ? ` lúc ${vnTime(p.air.measuredAt)} ${vnDay(p.air.measuredAt, true)}` : ''} (dữ liệu cũ)`
                              : pmInfo.kind === 'observed'
                                ? 'số đo mới nhất'
                                : 'trạm chưa có số đo gần đây'
                        }`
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
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  swapBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: glass.highlight,
    borderWidth: 1,
    borderColor: glass.border,
    marginBottom: 8,
  },
  swapText: { fontSize: 12, fontWeight: '700', color: text.primary },
  commuteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: glass.border,
    gap: 8,
  },
  commuteMain: { flex: 1 },
  commuteTitle: { fontSize: 14, fontWeight: '700', color: text.primary },
  commuteSub: { fontSize: 11, color: text.secondary, marginTop: 2 },
  commuteDel: { paddingHorizontal: 8, paddingVertical: 4 },
  commuteDelText: { fontSize: 15, color: text.faint },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  input: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: glass.border,
    color: text.primary,
    fontSize: 14,
  },
  saveBtn: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#FFFFFF' },
  saveText: { fontSize: 14, fontWeight: '800', color: text.dark },
  selectedPlace: { fontSize: 12, color: text.secondary, marginBottom: 6, fontWeight: '600' },
  customDivider: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.border,
  },
  customTools: { flexDirection: 'row', flexWrap: 'wrap' },
  pickerPanel: {
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: glass.border,
  },
  searchResultRow: {
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: glass.border,
  },
});
