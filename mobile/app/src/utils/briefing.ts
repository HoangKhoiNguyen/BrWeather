import type { Recommendation, StationSummary, Weather } from '../api/types';
import type { Profile } from '../profile';
import { dewPointC } from '../screens/WeatherScreen';
import { pm25Level, pmColors } from '../theme';
import { vnTime, weatherInfo } from '../components/ui';

export interface BriefingBadge {
  id: string;
  icon: string;
  text: string;
  color: string;
}

export interface DailyBriefing {
  headline: string;
  badges: BriefingBadge[];
  bestWindow: string | null;
  sourcesNote: string;
}

/**
 * Pure 5-second "What should I do today?" summary derived strictly from real API responses.
 * Never fabricates numbers; missing fields are omitted or marked clearly.
 */
export function buildDailyBriefing(params: {
  station: StationSummary | null;
  weather: Weather | null;
  bestSlot: Recommendation | null;
  profile: Profile | null;
}): DailyBriefing | null {
  const { station, weather, bestSlot, profile } = params;
  const pm = station && station.latest.status === 'ok' ? station.latest.pm25 : null;
  const temp = weather?.current.temperatureC ?? null;
  const code = weather?.current.weatherCode ?? null;

  if (pm === null && temp === null && !bestSlot) {
    return null;
  }

  const parts: string[] = [];
  if (temp !== null) {
    parts.push(`${Math.round(temp)}°C${code !== null ? ` · ${weatherInfo(code).label}` : ''}`);
  }
  if (pm !== null) {
    parts.push(`PM2.5 ${Math.round(pm)} µg/m³ (${pm25Level(pm).label})`);
  }
  const headline = parts.join('  ·  ') || 'Tóm tắt nhanh hôm nay';

  const badges: BriefingBadge[] = [];

  // 1. Air / mask action (stricter threshold for sensitive groups per US6.3)
  if (pm !== null) {
    const sensitive = profile !== null;
    const maskCutoff = sensitive ? 35 : 50;
    const highCutoff = sensitive ? 55 : 80;
    if (pm > highCutoff) {
      badges.push({
        id: 'air',
        icon: '😷',
        text: sensitive ? 'Hạn chế ra ngoài, đeo khẩu trang lọc bụi' : 'Nên đeo khẩu trang lọc bụi mịn',
        color: pmColors.veryHigh,
      });
    } else if (pm > maskCutoff) {
      badges.push({
        id: 'air',
        icon: '😷',
        text: 'Nên mang khẩu trang khi đi đường',
        color: pmColors.high,
      });
    } else if (pm <= 25) {
      badges.push({
        id: 'air',
        icon: '🌿',
        text: 'Không khí tốt cho hoạt động ngoài trời',
        color: pmColors.good,
      });
    } else {
      badges.push({
        id: 'air',
        icon: '🙂',
        text: 'Không khí mức trung bình',
        color: pmColors.moderate,
      });
    }
  }

  // 2. Rain probability in next 12 hours
  if (weather && weather.hourly.length > 0) {
    const probs = weather.hourly
      .slice(0, 12)
      .map(h => h.precipitationProbPct)
      .filter((v): v is number => v !== null);
    if (probs.length > 0) {
      const maxRain = Math.max(...probs);
      if (maxRain >= 50) {
        badges.push({
          id: 'rain',
          icon: '☂️',
          text: `Mang áo mưa (khả năng mưa tới ${Math.round(maxRain)}%)`,
          color: '#38BDF8',
        });
      } else if (maxRain < 25) {
        badges.push({
          id: 'rain',
          icon: '☀️',
          text: 'Ít khả năng mưa 12h tới',
          color: pmColors.good,
        });
      }
    }

    // 3. Hanoi nồm ẩm alert if active
    const hum = weather.current.humidityPct;
    const dew = dewPointC(temp, hum);
    if (hum !== null && temp !== null && dew !== null && hum >= 85 && (dew >= 18 || temp - dew <= 2.5)) {
      badges.push({
        id: 'nom',
        icon: '💦',
        text: `Trời nồm ẩm (${Math.round(hum)}%), nên đóng kín cửa`,
        color: pmColors.moderate,
      });
    }
  }

  const bestWindow = bestSlot ? `${vnTime(bestSlot.start)} – ${vnTime(bestSlot.end)}` : null;

  const sources: string[] = [];
  if (station && pm !== null) {
    sources.push(`${station.latest.source} (${station.name})`);
  }
  if (weather) {
    sources.push(weather.source);
  }
  const sourcesNote =
    sources.length > 0
      ? `Tổng hợp từ ${sources.join(' & ')}. Khuyến cáo chung, không thay thế tư vấn y tế.`
      : 'Khuyến cáo chung, không thay thế tư vấn y tế.';

  return { headline, badges, bestWindow, sourcesNote };
}
