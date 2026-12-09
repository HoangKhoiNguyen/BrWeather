import type { Weather } from '../api/types';

export type InsightTone = 'good' | 'medium' | 'bad' | 'unknown';

export interface LifestyleInsight {
  id: 'nom' | 'laundry' | 'car_wash' | 'uv';
  icon: string;
  title: string;
  label: string;
  detail: string;
  tone: InsightTone;
}

const NO_DATA = 'Chưa đủ dữ liệu';

function maxNonNull(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
  return valid.length === 0 ? null : Math.max(...valid);
}

/**
 * Pure, rule-based lifestyle & Hanoi micro-climate insights derived strictly from Open-Meteo Weather fields.
 * Missing inputs always produce "Chưa đủ dữ liệu" (never fabricated or coerced to 0).
 */
export function buildLifestyleInsights(w: Weather, dewC: number | null): LifestyleInsight[] {
  const { temperatureC, humidityPct, uvIndex } = w.current;

  // 1. Nồm ẩm Hà Nội (dựa vào độ ẩm tương đối và điểm sương Magnus)
  let nom: LifestyleInsight;
  if (humidityPct === null || temperatureC === null || dewC === null) {
    nom = {
      id: 'nom',
      icon: '💦',
      title: 'Nồm ẩm Hà Nội',
      label: NO_DATA,
      detail: 'Cần nhiệt độ và độ ẩm hiện tại để đánh giá nguy cơ nồm ẩm.',
      tone: 'unknown',
    };
  } else if (humidityPct >= 85 && (dewC >= 18 || temperatureC - dewC <= 2.5)) {
    nom = {
      id: 'nom',
      icon: '💦',
      title: 'Nồm ẩm Hà Nội',
      label: 'Nguy cơ nồm ẩm cao',
      detail: `Độ ẩm ${Math.round(humidityPct)}%, điểm sương ~${Math.round(dewC)}°C. Nên đóng kín cửa, bật hút ẩm hoặc điều hòa chế độ Dry.`,
      tone: 'bad',
    };
  } else if (humidityPct >= 75) {
    nom = {
      id: 'nom',
      icon: '💧',
      title: 'Nồm ẩm Hà Nội',
      label: 'Độ ẩm khá cao',
      detail: `Độ ẩm ${Math.round(humidityPct)}%, điểm sương ~${Math.round(dewC)}°C. Không khí hơi ẩm.`,
      tone: 'medium',
    };
  } else {
    nom = {
      id: 'nom',
      icon: '🍃',
      title: 'Nồm ẩm Hà Nội',
      label: 'Khô thoáng',
      detail: `Độ ẩm ${Math.round(humidityPct)}%, ít nguy cơ nồm ẩm.`,
      tone: 'good',
    };
  }

  // 2. Phơi quần áo (xác suất mưa 12 giờ tới + độ ẩm hiện tại)
  const maxRain12h = maxNonNull(w.hourly.slice(0, 12).map(h => h.precipitationProbPct));
  let laundry: LifestyleInsight;
  if (maxRain12h === null && humidityPct === null) {
    laundry = {
      id: 'laundry',
      icon: '👕',
      title: 'Phơi quần áo',
      label: NO_DATA,
      detail: 'Thiếu dự báo mưa 12 giờ tới và độ ẩm.',
      tone: 'unknown',
    };
  } else if (maxRain12h !== null && maxRain12h >= 50) {
    laundry = {
      id: 'laundry',
      icon: '👕',
      title: 'Phơi quần áo',
      label: 'Không nên phơi ngoài trời',
      detail: `Khả năng có mưa 12 giờ tới lên tới ${Math.round(maxRain12h)}%.`,
      tone: 'bad',
    };
  } else if (humidityPct !== null && humidityPct >= 85) {
    laundry = {
      id: 'laundry',
      icon: '👕',
      title: 'Phơi quần áo',
      label: 'Lâu khô',
      detail: `Độ ẩm hiện tại ${Math.round(humidityPct)}%, đồ dễ có mùi ẩm nếu phơi kín gió.`,
      tone: 'medium',
    };
  } else {
    laundry = {
      id: 'laundry',
      icon: '👕',
      title: 'Phơi quần áo',
      label: 'Thuận lợi phơi đồ',
      detail:
        maxRain12h !== null
          ? `Khả năng mưa 12 giờ tới thấp (tối đa ${Math.round(maxRain12h)}%).`
          : `Độ ẩm hiện tại ${Math.round(humidityPct as number)}%, khá thoáng.`,
      tone: 'good',
    };
  }

  // 3. Rửa xe (xác suất mưa cao nhất trong 2 ngày tới)
  const maxRain2d = maxNonNull(w.daily.slice(0, 2).map(d => d.precipitationProbMaxPct));
  let carWash: LifestyleInsight;
  if (maxRain2d === null) {
    carWash = {
      id: 'car_wash',
      icon: '🚗',
      title: 'Rửa xe',
      label: NO_DATA,
      detail: 'Thiếu dự báo xác suất mưa 2 ngày tới.',
      tone: 'unknown',
    };
  } else if (maxRain2d >= 50) {
    carWash = {
      id: 'car_wash',
      icon: '🚗',
      title: 'Rửa xe',
      label: 'Nên hoãn rửa xe',
      detail: `Khả năng có mưa 2 ngày tới lên tới ${Math.round(maxRain2d)}%.`,
      tone: 'bad',
    };
  } else if (maxRain2d >= 30) {
    carWash = {
      id: 'car_wash',
      icon: '🚗',
      title: 'Rửa xe',
      label: 'Cân nhắc',
      detail: `Khả năng có mưa 2 ngày tới khoảng ${Math.round(maxRain2d)}%.`,
      tone: 'medium',
    };
  } else {
    carWash = {
      id: 'car_wash',
      icon: '🚗',
      title: 'Rửa xe',
      label: 'Thích hợp rửa xe',
      detail: `2 ngày tới khả năng mưa thấp (tối đa ${Math.round(maxRain2d)}%).`,
      tone: 'good',
    };
  }

  // 4. Chống nắng UV
  let uvCare: LifestyleInsight;
  if (uvIndex === null) {
    uvCare = {
      id: 'uv',
      icon: '🕶️',
      title: 'Bảo vệ UV',
      label: NO_DATA,
      detail: 'Không có số liệu chỉ số UV hiện tại.',
      tone: 'unknown',
    };
  } else if (uvIndex >= 8) {
    uvCare = {
      id: 'uv',
      icon: '🕶️',
      title: 'Bảo vệ UV',
      label: 'Che chắn kỹ',
      detail: `Chỉ số UV ${uvIndex} (rất cao), nên đội mũ, kính râm và kem chống nắng.`,
      tone: 'bad',
    };
  } else if (uvIndex >= 6) {
    uvCare = {
      id: 'uv',
      icon: '🕶️',
      title: 'Bảo vệ UV',
      label: 'Nên che chắn',
      detail: `Chỉ số UV ${uvIndex} (cao), hạn chế nắng gắt trực tiếp.`,
      tone: 'medium',
    };
  } else if (uvIndex >= 3) {
    uvCare = {
      id: 'uv',
      icon: '🕶️',
      title: 'Bảo vệ UV',
      label: 'Vừa phải',
      detail: `Chỉ số UV ${uvIndex} (trung bình).`,
      tone: 'medium',
    };
  } else {
    uvCare = {
      id: 'uv',
      icon: '🕶️',
      title: 'Bảo vệ UV',
      label: 'UV thấp',
      detail: `Chỉ số UV ${uvIndex}, ít tác động.`,
      tone: 'good',
    };
  }

  return [nom, laundry, carWash, uvCare];
}
