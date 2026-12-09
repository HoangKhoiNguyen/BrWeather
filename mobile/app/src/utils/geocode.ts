/**
 * Hanoi address search and reverse geocoding via OpenStreetMap Nominatim (free, no API key).
 * Always falls back cleanly to coordinates when offline or rate-limited.
 */

export interface GeoCandidate {
  label: string;
  subtitle: string;
  lat: number;
  lon: number;
}

// Bounding box covering greater Hanoi (west, north, east, south)
const HANOI_VIEWBOX = '105.28,21.39,106.03,20.56';
const HEADERS = {
  Accept: 'application/json',
  'Accept-Language': 'vi',
  'User-Agent': 'brWeather-app/1.0 (Hanoi air quality & weather)',
};

/** Keep a concise 1–2 part Vietnamese place name (<= 40 chars) from Nominatim's full display_name. */
export function shortPlaceLabel(displayName: string, fallback = 'Vị trí đã chọn'): string {
  const parts = displayName
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (parts.length === 0) {
    return fallback;
  }
  const joined = parts.slice(0, 2).join(', ');
  return joined.length <= 40 ? joined : parts[0].slice(0, 40);
}

/** Fallback coordinate label when reverse geocoding is unavailable. */
export function coordLabel(prefix: string, lat: number, lon: number): string {
  return `${prefix} (${lat.toFixed(3)}, ${lon.toFixed(3)})`;
}

export async function searchHanoiPlaces(query: string): Promise<GeoCandidate[]> {
  const q = query.trim();
  if (q.length < 2) {
    return [];
  }
  const url =
    `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=vn` +
    `&viewbox=${HANOI_VIEWBOX}&bounded=1&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`Geocode HTTP ${res.status}`);
  }
  const rows = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
  return rows
    .map(r => {
      const lat = Number(r.lat);
      const lon = Number(r.lon);
      const full = r.display_name ?? '';
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || !full) {
        return null;
      }
      return {
        label: shortPlaceLabel(full),
        subtitle: full,
        lat,
        lon,
      };
    })
    .filter((x): x is GeoCandidate => x !== null);
}

export async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${lat}&lon=${lon}`;
    const res = await fetch(url, { headers: HEADERS });
    if (!res.ok) {
      return null;
    }
    const data = (await res.json()) as { display_name?: string };
    return data.display_name ? shortPlaceLabel(data.display_name) : null;
  } catch {
    return null;
  }
}
