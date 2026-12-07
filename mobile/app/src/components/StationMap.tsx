import { Camera, Map, Marker } from '@maplibre/maplibre-react-native';
import React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';

import type { FireHotspot, StationSummary } from '../api/types';
import type { Place } from '../location';
import { glass, pm25Level, pmColors, text } from '../theme';

// OpenFreeMap serves OpenStreetMap vector tiles without an API key
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_HEIGHT = 280;
const MIN_ZOOM = 8;
const MAX_ZOOM = 12.5;

/**
 * Centre and zoom (Web Mercator) so every point fits in a widthPx x heightPx view with some padding.
 * Used instead of a fixed zoom, which cut off stations far from the chosen place (bug #179).
 */
export function fitView(points: Array<[number, number]>, widthPx: number, heightPx: number, paddingPx = 36) {
  const lons = points.map(p => p[0]);
  const lats = points.map(p => p[1]);
  const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const west = Math.min(...lons);
  const east = Math.max(...lons);
  const ySouth = mercY(Math.min(...lats));
  const yNorth = mercY(Math.max(...lats));
  const centerLat = (Math.atan(Math.sinh((ySouth + yNorth) / 2)) * 180) / Math.PI;
  const usableW = Math.max(1, widthPx - 2 * paddingPx);
  const usableH = Math.max(1, heightPx - 2 * paddingPx);
  // At zoom z the world is 512 * 2^z px wide (MapLibre tiles are 512 px): 360° of longitude, 2π of Mercator y
  const zoomLon = east > west ? Math.log2((usableW * 360) / ((east - west) * 512)) : MAX_ZOOM;
  const zoomLat = yNorth > ySouth ? Math.log2((usableH * 2 * Math.PI) / ((yNorth - ySouth) * 512)) : MAX_ZOOM;
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoomLon, zoomLat));
  return { center: [(west + east) / 2, centerLat] as [number, number], zoom };
}

/**
 * Stations coloured by PM2.5. A station without a recent reading (missing or stale) is grey with "–",
 * as US2.2 asks ("trạm không có số mới màu xám"); its last value is still shown on the detail screen.
 * Tapping one opens its detail (T2.2-1, T2.2-2).
 */
export function StationMap({
  stations,
  place,
  onOpen,
  fires = [],
}: {
  stations: StationSummary[];
  place: Place;
  onOpen: (s: StationSummary) => void;
  fires?: FireHotspot[];
}) {
  const view = fitView(
    [[place.lon, place.lat], ...stations.map(s => [s.lon, s.lat] as [number, number])],
    Dimensions.get('window').width - 32,
    MAP_HEIGHT,
  );
  return (
    <View>
      <View style={styles.wrap}>
        <Map style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE} logo={false} compass={false} attribution>
          <Camera center={view.center} zoom={view.zoom} />
          <Marker id="place" lngLat={[place.lon, place.lat]}>
            <View style={styles.me}>
              <View style={styles.meDot} />
            </View>
          </Marker>
          {fires.map((f, i) => (
            <Marker key={`fire-${i}`} id={`fire-${i}`} lngLat={[f.lon, f.lat]}>
              <Text accessibilityLabel="Điểm cháy phát hiện từ vệ tinh" style={styles.fire}>
                🔥
              </Text>
            </Marker>
          ))}
          {stations.map(s => {
            const current = s.latest.status === 'ok' ? s.latest.pm25 : null;
            const level = pm25Level(current);
            return (
              <Marker key={s.id} id={`station-${s.id}`} lngLat={[s.lon, s.lat]} onPress={() => onOpen(s)}>
                <View
                  accessibilityLabel={`Trạm ${s.name}, ${current === null ? 'không có số đo mới' : `${current} microgam`}`}
                  style={[styles.pin, { backgroundColor: level.color }]}>
                  <Text style={styles.pinText}>{current === null ? '–' : Math.round(current)}</Text>
                </View>
              </Marker>
            );
          })}
        </Map>
      </View>
      <MapLegend withFires={fires.length > 0} />
    </View>
  );
}

const LEGEND = [
  { label: 'Tốt', color: pmColors.good },
  { label: 'Trung bình', color: pmColors.moderate },
  { label: 'Kém', color: pmColors.high },
  { label: 'Xấu', color: pmColors.veryHigh },
  { label: 'Rất xấu', color: pmColors.veryBad },
  { label: 'Nguy hại', color: pmColors.hazardous },
  { label: 'Không có số mới', color: pmColors.none },
];

function MapLegend({ withFires }: { withFires: boolean }) {
  return (
    <View style={styles.legend} accessibilityLabel="Chú giải màu trạm theo PM2.5">
      {LEGEND.map(l => (
        <View key={l.label} style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: l.color }]} />
          <Text style={styles.legendText}>{l.label}</Text>
        </View>
      ))}
      {withFires ? <Text style={styles.legendText}>🔥 Điểm cháy (vệ tinh)</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    height: MAP_HEIGHT,
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: glass.border,
    backgroundColor: glass.bg,
  },
  pin: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 6,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
  },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginHorizontal: 20, marginTop: -6, marginBottom: 14 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendDot: { width: 9, height: 9, borderRadius: 5, borderWidth: 1, borderColor: '#FFFFFF' },
  legendText: { fontSize: 11, color: text.secondary },
  fire: { fontSize: 16 },
  pinText: { fontSize: 13, fontWeight: '800', color: text.dark },
  me: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(59,130,246,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#3B82F6', borderWidth: 2, borderColor: '#FFFFFF' },
});
