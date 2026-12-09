import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import React, { useState } from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';

import type { RouteConditions, RoutePoint } from '../api/types';
import { glass, pm25Level, pmColors, text } from '../theme';
import { fitView } from './StationMap';
import { vnTime, weatherInfo } from './ui';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_HEIGHT = 240;

function pmAt(p: RoutePoint): { value: number | null; stale: boolean } {
  if (p.air.forecastAtPass !== null) {
    return { value: p.air.forecastAtPass, stale: false };
  }
  if (p.air.value !== null) {
    return { value: p.air.value, stale: p.air.status !== 'ok' };
  }
  return { value: null, stale: false };
}

/**
 * Interactive MapLibre route visualization: draws the route polyline (dashed if straight-line estimated)
 * and places PM2.5-coloured markers at every sampled waypoint.
 */
export function RouteMap({ data }: { data: RouteConditions }) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const { points, route } = data;
  if (points.length === 0) {
    return null;
  }

  const coords: Array<[number, number]> = points.map(p => [p.lon, p.lat]);
  const view = fitView(coords, Dimensions.get('window').width - 32, MAP_HEIGHT, 44);
  const lineData = {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'LineString' as const,
      coordinates: coords,
    },
  };

  const selected = selectedIdx !== null && selectedIdx < points.length ? points[selectedIdx] : null;
  const selectedPm = selected ? pmAt(selected) : null;

  return (
    <View style={styles.container}>
      <View style={styles.wrap}>
        <Map style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE} logo={false} compass={false} attribution>
          <Camera center={view.center} zoom={view.zoom} />
          {coords.length >= 2 ? (
            <GeoJSONSource id="route-line-src" data={lineData}>
              <Layer
                id="route-line"
                type="line"
                style={{
                  lineColor: '#38BDF8',
                  lineWidth: 4,
                  lineOpacity: 0.9,
                  ...(route.estimated ? { lineDasharray: [2, 2] } : {}),
                }}
              />
            </GeoJSONSource>
          ) : null}
          {points.map((p, i) => {
            const pmInfo = pmAt(p);
            const pm = pmInfo.value;
            const level = pm25Level(pm);
            const isStart = i === 0;
            const isEnd = i === points.length - 1;
            const badge = isStart ? 'A' : isEnd ? 'B' : String(i + 1);
            return (
              <Marker
                key={`rp-${p.index}`}
                id={`rp-${p.index}`}
                lngLat={[p.lon, p.lat]}
                onPress={() => setSelectedIdx(prev => (prev === i ? null : i))}>
                <View
                  accessibilityLabel={`${p.label}, PM2.5 ${pm === null ? 'không có dữ liệu' : Math.round(pm)}`}
                  style={[
                    styles.pin,
                    { backgroundColor: level.color },
                    selectedIdx === i && styles.pinSelected,
                  ]}>
                  <Text style={styles.pinBadge}>{badge}</Text>
                  <Text style={styles.pinVal}>{pm === null ? '–' : Math.round(pm)}</Text>
                </View>
              </Marker>
            );
          })}
        </Map>
      </View>

      <View style={styles.metaBar}>
        <Text style={styles.metaText}>
          📏 {Math.round(route.distanceKm * 10) / 10} km · ⏱️ ~{Math.round(route.durationMin)} phút
          {route.estimated ? ' · ước lượng đường thẳng' : ''}
        </Text>
      </View>

      {selected ? (
        <View style={styles.callout}>
          <Text style={styles.calloutTitle}>
            {selected.label} · {vnTime(selected.passAt)}
          </Text>
          <Text style={styles.calloutBody}>
            {selected.weather
              ? `${weatherInfo(selected.weather.weatherCode).icon} ${selected.weather.temperatureC === null ? '–' : Math.round(selected.weather.temperatureC)}°C · 💧${
                  selected.weather.precipitationProbPct === null ? '–' : Math.round(selected.weather.precipitationProbPct)
                }%`
              : 'Thời tiết: Không có dữ liệu'}
            {'  ·  '}
            <Text style={selectedPm && selectedPm.value !== null ? { color: pm25Level(selectedPm.value).color, fontWeight: '800' } : null}>
              PM2.5{' '}
              {!selectedPm || selectedPm.value === null
                ? 'không có dữ liệu'
                : `${Math.round(selectedPm.value)} µg/m³${selectedPm.stale ? ' (cũ)' : ''}`}
            </Text>
          </Text>
          {selected.anomalies.length > 0 ? (
            <Text style={styles.calloutAnomaly}>⚠️ Có {selected.anomalies.length} bất thường PM2.5 gần điểm này</Text>
          ) : null}
        </View>
      ) : (
        <Text style={styles.hint}>Chạm vào điểm A, B hoặc điểm giữa trên bản đồ để xem nhanh điều kiện.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 14 },
  wrap: {
    height: MAP_HEIGHT,
    marginHorizontal: 16,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: glass.border,
    backgroundColor: glass.bg,
  },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
  },
  pinSelected: {
    transform: [{ scale: 1.15 }],
    borderColor: '#0B1530',
  },
  pinBadge: { fontSize: 10, fontWeight: '900', color: text.dark },
  pinVal: { fontSize: 12, fontWeight: '800', color: text.dark },
  metaBar: { marginHorizontal: 20, marginTop: 8 },
  metaText: { fontSize: 12, fontWeight: '600', color: text.secondary },
  hint: { fontSize: 11, color: text.faint, marginHorizontal: 20, marginTop: 4 },
  callout: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 12,
    borderRadius: 16,
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  calloutTitle: { fontSize: 13, fontWeight: '700', color: text.primary },
  calloutBody: { fontSize: 12, color: text.secondary, marginTop: 3 },
  calloutAnomaly: { fontSize: 11, color: pmColors.moderate, marginTop: 4, fontWeight: '600' },
});
