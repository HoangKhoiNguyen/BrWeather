// Sample data so the UI can be built before the backend is ready. Everything here is invented.
import { distanceKm } from '../location';
import type {
  Advice,
  Explanation,
  FireHotspots,
  RouteConditions,
  RouteRequest,
  SourceComparison,
  AlertEvent,
  RecommendationRequest,
  RecommendationResult,
  SeriesPoint,
  StationDetail,
  StationHistory,
  StationSummary,
  Subscription,
  Weather,
  WeatherDay,
  WeatherHour,
} from './types';

const HOUR = 3600 * 1000;
const VN_OFFSET = 7 * HOUR;

function currentHour(): number {
  return Math.floor(Date.now() / HOUR) * HOUR;
}

function iso(t: number): string {
  return new Date(t).toISOString();
}

function vnHour(t: number): number {
  return new Date(t + VN_OFFSET).getUTCHours();
}

// PM2.5 peaks in the morning and late evening rush hours
function pm25At(t: number, base: number): number {
  const h = vnHour(t);
  const shape =
    1 +
    0.35 * Math.exp(-((h - 8) ** 2) / 6) +
    0.5 * Math.exp(-((h - 21) ** 2) / 8) -
    0.25 * Math.exp(-((h - 14) ** 2) / 10);
  const wobble = 1 + 0.08 * Math.sin(t / (5 * HOUR));
  return Math.round(base * shape * wobble * 10) / 10;
}

function rainAt(t: number): number {
  const h = vnHour(t);
  return Math.max(5, Math.round(55 * Math.exp(-((h - 17) ** 2) / 9)));
}

function temperatureAt(t: number): number {
  const h = vnHour(t);
  return Math.round((22 + 5 * Math.cos(((h - 14) * Math.PI) / 12)) * 10) / 10;
}

function codeAt(t: number): number {
  const rain = rainAt(t);
  if (rain > 45) {
    return 61;
  }
  if (rain > 25) {
    return 3;
  }
  return vnHour(t) >= 6 && vnHour(t) <= 17 ? 1 : 2;
}

const STATIONS: Array<{ id: number; name: string; lat: number; lon: number; base: number; rel: 'high' | 'medium' | 'low' }> = [
  { id: 2161292, name: 'Số 46 Lưu Quang Vũ', lat: 21.0205, lon: 105.8025, base: 46, rel: 'high' },
  { id: 4946812, name: 'Công viên Nhân Chính', lat: 21.0055, lon: 105.8035, base: 58, rel: 'high' },
  { id: 4946813, name: 'Số 1 Giải Phóng - Bạch Mai', lat: 21.0005, lon: 105.8415, base: 63, rel: 'high' },
  { id: 2161306, name: 'Minh Khai - Bắc Từ Liêm', lat: 21.0705, lon: 105.7595, base: 41, rel: 'medium' },
  { id: 6123215, name: 'Dragon', lat: 21.032, lon: 105.852, base: 52, rel: 'medium' },
  { id: 2161317, name: 'Thanh Xuân - Sóc Sơn', lat: 21.2535, lon: 105.8355, base: 38, rel: 'high' },
];

// Stations with these states, so every UI state is visible with sample data
const STALE_ID = 2161306;
const MISSING_ID = 6123215;
// Not enough history yet: the detail screen must say "chưa có dự báo"
const NO_FORECAST_IDS = [MISSING_ID, 2161317];

export function mockStations(lat: number, lon: number): StationSummary[] {
  const now = currentHour();
  return STATIONS.map((s): StationSummary => {
    const stale = s.id === STALE_ID;
    const missing = s.id === MISSING_ID;
    const measured = stale ? now - 6 * HOUR : now;
    return {
      id: s.id,
      name: s.name,
      lat: s.lat,
      lon: s.lon,
      distanceKm: Math.round(distanceKm(lat, lon, s.lat, s.lon) * 10) / 10,
      latest: {
        pm25: missing ? null : pm25At(measured, s.base),
        unit: 'µg/m³',
        measuredAt: missing ? null : iso(measured),
        source: 'OpenAQ',
        kind: 'observed',
        reliability: missing ? null : stale ? 'low' : s.rel,
        reliabilityReason: missing
          ? null
          : stale
            ? 'Số đo mới nhất cách đây 6 giờ nên có thể chưa phản ánh hiện tại.'
            : 'Số đo mới, trong khoảng hợp lý và gần với các trạm lân cận.',
        status: missing ? 'missing' : stale ? 'stale' : 'ok',
      },
    };
  }).sort((a, b) => a.distanceKm - b.distanceKm);
}

export function mockStationDetail(id: number): StationDetail {
  const base = STATIONS.find(s => s.id === id)?.base ?? 50;
  const now = currentHour();
  const history: SeriesPoint[] = [];
  for (let k = 23; k >= 0; k--) {
    const t = now - k * HOUR;
    history.push({ time: iso(t), value: k === 9 || k === 10 ? null : pm25At(t, base) });
  }
  const hasForecast = !NO_FORECAST_IDS.includes(id);
  const forecast: SeriesPoint[] = [];
  for (let k = 1; k <= 24; k++) {
    const t = now + k * HOUR;
    forecast.push({ time: iso(t), value: pm25At(t, base * 1.05) });
  }
  return {
    history,
    forecast: hasForecast ? forecast : null,
    forecastIssuedAt: hasForecast ? iso(now) : null,
    modelVersion: hasForecast ? 'baseline-persistence (mẫu)' : null,
    forecastAccuracy: {
      modelVersion: 'persistence-v1',
      windowStart: iso(now - 7 * 24 * HOUR),
      windowEnd: iso(now),
      computedAt: iso(now),
      horizons: [
        { hours: 1, mae: 6.4, sampleCount: 150, sufficient: true },
        { hours: 6, mae: 15.9, sampleCount: 140, sufficient: true },
        { hours: 24, mae: null, sampleCount: 3, sufficient: false },
      ],
    },
    anomalies: [
      {
        id: 1,
        time: iso(now - 14 * HOUR),
        endTime: iso(now - 12 * HOUR),
        category: 'environment',
        description: 'PM2.5 tăng nhanh trong 3 giờ, trạm lân cận cũng tăng.',
      },
      {
        id: 2,
        time: iso(now - 9 * HOUR),
        endTime: iso(now - 9 * HOUR),
        category: 'data',
        description: 'Mất tín hiệu 2 giờ, không tính vào phân tích.',
      },
    ],
  };
}

export function mockStationHistory(id: number, days: 1 | 3 | 7): StationHistory {
  const base = STATIONS.find(s => s.id === id)?.base ?? 50;
  const now = currentHour();
  const points: SeriesPoint[] = [];
  for (let k = days * 24 - 1; k >= 0; k--) {
    const t = now - k * HOUR;
    points.push({ time: iso(t), value: k % 37 === 9 ? null : pm25At(t, base) });
  }
  return { stationId: id, days, unit: 'µg/m³', source: 'OpenAQ', kind: 'observed', points };
}

export function mockExplanation(anomalyId: number): Explanation {
  return {
    schema_version: 'explanation-output/1',
    anomaly_id: anomalyId,
    text: 'Tại trạm mẫu, PM2.5 tăng bất thường trong 3 giờ liền. Có trạm lân cận cũng ghi nhận thay đổi cùng chiều. Vì vậy nhiều khả năng đây là biến động thật của không khí trong khu vực. Dữ liệu hiện có không cho biết nguồn gây ra biến động.',
    fallback: true,
    fallback_reason: 'llm_disabled',
    label: 'Văn bản mẫu',
    model: 'template-v1',
    issues: [],
    generated_at: new Date().toISOString(),
  };
}

export function mockFires(): FireHotspots {
  const t = iso(currentHour() - 20 * HOUR);
  return {
    hours: 48,
    source: 'NASA FIRMS (VIIRS 375 m, NOAA-20 và NOAA-21)',
    attribution: 'NASA FIRMS / LANCE / ESDIS',
    note: 'Dữ liệu mẫu. Điểm cháy phát hiện từ vệ tinh, chưa được xác nhận là đám cháy.',
    latestFetchedAt: iso(currentHour()),
    hotspots: [
      { acqTime: t, lat: 21.1929, lon: 105.7639, satellite: 'NOAA-21', confidence: 'nominal', frpMw: 4.2, distanceKm: 20.4 },
      { acqTime: t, lat: 20.7112, lon: 105.5507, satellite: 'NOAA-21', confidence: 'high', frpMw: 7.55, distanceKm: 47.3 },
    ],
  };
}

export function mockSourceComparison(): SourceComparison {
  const t = iso(currentHour());
  return {
    sources: [
      { name: 'OpenAQ', kind: 'observed', scale: 'ugm3', value: 42, unit: 'µg/m³', distanceKm: 2.4, measuredAt: t, stationKey: 'openaq:1', stationName: 'Trạm mẫu', gridKm: null, attribution: 'OpenAQ', status: 'ok' },
      { name: 'aqicn', kind: 'observed', scale: 'us_aqi', value: 117, unit: 'AQI', distanceKm: 5.7, measuredAt: t, stationKey: 'aqicn:1', stationName: 'Hanoi', gridKm: null, attribution: 'World Air Quality Index Project (aqicn.org) và cơ quan gốc', status: 'ok' },
      { name: 'Open-Meteo', kind: 'modelled', scale: 'ugm3', value: 55, unit: 'µg/m³', distanceKm: null, measuredAt: t, stationKey: null, stationName: null, gridKm: 45, attribution: 'Open-Meteo Air Quality (CAMS), CC BY 4.0', status: 'ok' },
    ],
    causes: ['different_scale', 'coarse_grid', 'different_station'],
    sentence: 'Số liệu khác nhau chủ yếu vì hai nguồn dùng thang khác nhau (nồng độ PM2.5 tính bằng µg/m³ và chỉ số AQI theo thang của Mỹ), nên cùng một mức bụi sẽ ra hai con số khác nhau, và Open-Meteo là dữ liệu mô hình tính trên ô lưới rộng khoảng 45 km, chỉ cho mức chung của cả vùng chứ không đo tại một điểm.',
    note: 'Dữ liệu mẫu.',
  };
}

export function mockRouteConditions(req: RouteRequest): RouteConditions {
  const start = new Date(req.departAt).getTime();
  const points = [0, 1, 2].map(i => {
    const t = start + i * 10 * 60 * 1000;
    const lat = req.from.lat + ((req.to.lat - req.from.lat) * i) / 2;
    const lon = req.from.lon + ((req.to.lon - req.from.lon) * i) / 2;
    return {
      index: i,
      label: i === 0 ? req.from.label : i === 2 ? req.to.label : 'Điểm 2 trên tuyến',
      lat,
      lon,
      passAt: iso(t),
      weather: {
        time: iso(Math.floor(t / HOUR) * HOUR), temperatureC: temperatureAt(t), precipitationProbPct: rainAt(t),
        precipitationMm: 0, windKmh: 8, windDirectionDeg: 90, weatherCode: codeAt(t), flags: [],
      },
      air: { stationId: 1, stationName: 'Trạm mẫu', distanceKm: 1.5, value: 45, measuredAt: iso(currentHour()), status: 'ok' as const, forecastAtPass: 48 },
      anomalies: [],
    };
  });
  return {
    route: { source: 'Ước lượng đường thẳng', profile: req.profile, distanceKm: 6.5, durationMin: 20, estimated: true, attribution: null,
      safetyNotice: 'Thông tin tuyến chỉ mang tính tham khảo; luôn tuân thủ biển báo, luật giao thông và điều kiện thực tế.' },
    departAt: req.departAt,
    points,
    summary: { text: 'Tuyến khoảng 6,5 km, đi khoảng 20 phút (ước lượng). PM2.5 cao nhất dọc tuyến khoảng 48 µg/m³.', recommendations: [], missingTopics: [], disclaimer: 'Khuyến cáo chung, không thay thế tư vấn y tế.' },
    departures: [],
    note: 'Chỉ là điều kiện tại vài điểm trên tuyến, không chính xác theo từng đoạn phố.',
  };
}

export function mockAdvice(profile: string | null): Advice {
  return {
    profile,
    inputs: { pm25_now: 62.5, rain_prob_max_6h: 70, rain_sum_12h: 3, thunderstorm_6h: false, temp_max_today: 31, uv_max_today: 6 },
    station: { id: 2161306, name: 'Minh Khai - Bắc Từ Liêm', distanceKm: 3.1, measuredAt: new Date().toISOString(), status: 'ok' },
    weatherIssuedAt: new Date().toISOString(),
    recommendations: [
      {
        id: profile ? 'SENS_PM_MASK' : 'PM_MASK',
        topic: 'air',
        message: profile
          ? 'Bạn thuộc nhóm nhạy cảm: đeo khẩu trang đạt chuẩn khi ra ngoài, kể cả khi chỉ ra ngoài một lúc.'
          : 'Đeo khẩu trang đạt chuẩn, đeo đúng cách khi ra ngoài.',
        evidence: profile
          ? 'PM2.5 hiện tại 62,5 µg/m³, trên mức 25 µg/m³ (ngưỡng cho nhóm nhạy cảm).'
          : 'PM2.5 hiện tại 62,5 µg/m³, trên mức 50 µg/m³.',
        sources: ['BYT_AQI_GUIDANCE'],
      },
      { id: 'RAIN_COAT', topic: 'rain', message: 'Mang theo áo mưa.', evidence: 'Khả năng có mưa trong 6 giờ tới lên tới 70%.', sources: ['PO_RAIN_50'] },
    ],
    missingTopics: [],
    disclaimer: 'Khuyến cáo chung, không thay thế tư vấn y tế.',
  };
}

export function mockWeather(): Weather {
  const now = currentHour();
  const hourly: WeatherHour[] = [];
  for (let k = 0; k < 24; k++) {
    const t = now + k * HOUR;
    hourly.push({
      time: iso(t),
      temperatureC: temperatureAt(t),
      precipitationProbPct: rainAt(t),
      precipitationMm: rainAt(t) >= 50 ? 1.2 : 0,
      windKmh: 6 + (k % 5),
      windDirectionDeg: 45,
      weatherCode: codeAt(t),
      flags:
        k === 5
          ? [{ code: 'thunderstorm', label: 'Dông', threshold: 'WMO 95/96/99', note: 'Theo dự báo của Open-Meteo, có dông.' }]
          : [],
    });
  }
  const codes = [1, 3, 61, 80, 2, 1, 3];
  const daily: WeatherDay[] = codes.map((code, i) => ({
    date: iso(now + i * 24 * HOUR).slice(0, 10),
    maxC: 27 - (i % 3),
    minC: 20 - (i % 2),
    precipitationMm: code >= 61 ? 4.5 + i : 0,
    precipitationProbMaxPct: code >= 61 ? 70 : 10,
    weatherCode: code,
    sunrise: iso(now + i * 24 * HOUR - 3 * HOUR),
    sunset: iso(now + i * 24 * HOUR + 8 * HOUR),
    flags: [],
  }));
  return {
    fetchedAt: iso(now),
    source: 'Open-Meteo',
    kind: 'modelled',
    current: {
      temperatureC: temperatureAt(now),
      apparentC: temperatureAt(now) + 1,
      humidityPct: 76,
      precipitationMm: 0,
      windKmh: 7.2,
      windDirectionDeg: 45,
      uvIndex: 4,
      weatherCode: codeAt(now),
    },
    hourly,
    daily,
  };
}

export function mockRecommendations(req: RecommendationRequest): RecommendationResult {
  // Candidates start on the hour tomorrow, inside the chosen window (Vietnam time)
  const tomorrow = Math.floor((Date.now() + VN_OFFSET) / (24 * HOUR) + 1) * 24 * HOUR - VN_OFFSET;
  const hours = Math.ceil(req.durationMinutes / 60);
  const candidates = [];
  for (let h = req.windowStartHour; h + hours <= req.windowEndHour; h++) {
    const start = tomorrow + h * HOUR;
    const span = Array.from({ length: hours }, (_, i) => start + i * HOUR);
    const pm25 = span.reduce((a, t) => a + pm25At(t, 50), 0) / hours;
    const rainPct = Math.max(...span.map(rainAt));
    const temperatureC = span.reduce((a, t) => a + temperatureAt(t), 0) / hours;
    const score = pm25 + 0.4 * rainPct + 2 * Math.abs(temperatureC - 24);
    candidates.push({ start, pm25, rainPct, temperatureC, score });
  }
  const options = candidates
    .sort((a, b) => a.score - b.score)
    .slice(0, 3)
    .map(c => ({
      start: iso(c.start),
      end: iso(c.start + req.durationMinutes * 60 * 1000),
      pm25: Math.round(c.pm25),
      rainPct: c.rainPct,
      temperatureC: Math.round(c.temperatureC),
      reason: `PM2.5 dự báo khoảng ${Math.round(c.pm25)} µg/m³, khả năng mưa ${c.rainPct}%, ${Math.round(c.temperatureC)}°C.`,
    }));
  return {
    options,
    explanation: options.length
      ? 'Khung giờ đầu tiên có PM2.5 dự báo thấp nhất trong khoảng bạn chọn và ít khả năng mưa. Đây là lựa chọn tương đối, không phải bảo đảm an toàn sức khỏe.'
      : 'Khoảng giờ đã chọn ngắn hơn thời lượng hoạt động.',
    usedFallback: true,
  };
}

export function mockSubscriptions(): Subscription[] {
  return [
    { id: 1, label: 'Nhà - Cầu Giấy', lat: 21.0362, lon: 105.7906, pm25Threshold: 50, useForecast: true, enabled: true },
    { id: 2, label: 'Công ty - Thanh Xuân', lat: 20.9938, lon: 105.8148, pm25Threshold: 80, useForecast: false, enabled: false },
  ];
}

export function mockAlerts(): AlertEvent[] {
  const now = currentHour();
  return [
    {
      id: 1,
      time: iso(now - 3 * HOUR),
      label: 'Nhà - Cầu Giấy',
      value: 64,
      reason: 'PM2.5 vượt ngưỡng 50 µg/m³ tại trạm Số 46 Lưu Quang Vũ.',
    },
    {
      id: 2,
      time: iso(now - 20 * HOUR),
      label: 'Nhà - Cầu Giấy',
      value: 57,
      reason: 'Dự báo PM2.5 vượt ngưỡng 50 µg/m³ lúc 21:00.',
    },
  ];
}
