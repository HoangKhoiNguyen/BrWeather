import { Camera, GeoJSONSource, Layer, Map, Marker } from '@maplibre/maplibre-react-native';
import type { PressEvent } from '@maplibre/maplibre-react-native';
import React from 'react';
import { Dimensions, StyleSheet, Text, View } from 'react-native';
import type { NativeSyntheticEvent } from 'react-native';

import { glass, pmColors, text } from '../theme';
import { fitView } from './StationMap';

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const MAP_HEIGHT = 250;

export interface MapPin {
  id: string;
  badge: string;
  color: string;
  lat: number;
  lon: number;
  label: string;
}

/**
 * Interactive MapLibre map where tapping anywhere reports (lat, lon) via onPick.
 * Renders all provided pins and (when 2+ pins) a dashed preview line connecting them.
 */
export function MapPinPicker({
  pins,
  onPick,
  hint,
}: {
  pins: MapPin[];
  onPick: (lat: number, lon: number) => void;
  hint: string;
}) {
  const coords: Array<[number, number]> =
    pins.length > 0 ? pins.map(p => [p.lon, p.lat]) : [[105.8542, 21.0285]];
  const view = fitView(coords, Dimensions.get('window').width - 32, MAP_HEIGHT, 48);

  const handlePress = (e: NativeSyntheticEvent<PressEvent>) => {
    const lngLat = e?.nativeEvent?.lngLat;
    if (Array.isArray(lngLat) && lngLat.length >= 2) {
      const [lon, lat] = lngLat;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        onPick(lat, lon);
      }
    }
  };

  const lineData =
    coords.length >= 2
      ? {
          type: 'Feature' as const,
          properties: {},
          geometry: {
            type: 'LineString' as const,
            coordinates: coords,
          },
        }
      : null;

  return (
    <View style={styles.container}>
      <View style={styles.wrap}>
        <Map
          style={StyleSheet.absoluteFill}
          mapStyle={MAP_STYLE}
          logo={false}
          compass={false}
          attribution
          onPress={handlePress}>
          <Camera center={view.center} zoom={pins.length <= 1 ? 12.2 : view.zoom} />
          {lineData ? (
            <GeoJSONSource id="picker-line-src" data={lineData}>
              <Layer
                id="picker-line"
                type="line"
                style={{
                  lineColor: '#38BDF8',
                  lineWidth: 3,
                  lineOpacity: 0.85,
                  lineDasharray: [2, 2],
                }}
              />
            </GeoJSONSource>
          ) : null}
          {pins.map(p => (
            <Marker key={p.id} id={p.id} lngLat={[p.lon, p.lat]}>
              <View
                accessibilityLabel={`${p.badge}: ${p.label}`}
                style={[styles.pin, { backgroundColor: p.color }]}>
                <Text style={styles.pinText}>{p.badge}</Text>
              </View>
            </Marker>
          ))}
        </Map>
      </View>
      <Text style={styles.hint}>{hint}</Text>
    </View>
  );
}

export const PIN_COLORS = {
  from: pmColors.good,
  to: pmColors.veryHigh,
  single: '#38BDF8',
};

const styles = StyleSheet.create({
  container: { marginTop: 8, marginBottom: 4 },
  wrap: {
    height: MAP_HEIGHT,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: glass.border,
    backgroundColor: glass.bg,
  },
  pin: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 7,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
  },
  pinText: { fontSize: 13, fontWeight: '900', color: text.dark },
  hint: { fontSize: 11, color: text.faint, marginTop: 6, lineHeight: 16 },
});
