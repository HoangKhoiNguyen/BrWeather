import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import { USE_MOCK } from '../api/client';
import type { Reliability, SeriesPoint } from '../api/types';
import { FAR_STATION_KM, PM_SCALE_MAX, glass, pm25Level, pmColors, pmRamp, text } from '../theme';
import { useGrow } from './anim';

const VN_OFFSET = 7 * 3600 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');

// Data is stored in UTC and always shown in Vietnam time, whatever the device clock says
export function vnTime(iso: string): string {
  const d = new Date(new Date(iso).getTime() + VN_OFFSET);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function vnDay(iso: string, short = false): string {
  const d = new Date(new Date(iso).getTime() + VN_OFFSET);
  const today = new Date(Date.now() + VN_OFFSET);
  if (d.getUTCDate() === today.getUTCDate() && d.getUTCMonth() === today.getUTCMonth()) {
    return 'Hôm nay';
  }
  const names = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  return short ? names[d.getUTCDay()] : `${names[d.getUTCDay()]}, ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}`;
}

export function weatherInfo(code: number | null, night = false): { icon: string; label: string } {
  if (code === null) {
    return { icon: '–', label: 'Không rõ' };
  }
  if (code <= 1) {
    return night ? { icon: '🌙', label: 'Trời quang' } : { icon: '☀️', label: 'Nắng' };
  }
  if (code === 2) {
    return { icon: night ? '☁️' : '⛅', label: 'Có mây' };
  }
  if (code === 3) {
    return { icon: '☁️', label: 'Nhiều mây' };
  }
  if (code >= 45 && code <= 48) {
    return { icon: '🌫️', label: 'Sương mù' };
  }
  if (code >= 95) {
    return { icon: '⛈️', label: 'Giông' };
  }
  return { icon: '🌧️', label: 'Mưa' };
}

export function fmt(v: number | null, unit = ''): string {
  return v === null ? '–' : `${v}${unit}`;
}

/** Frosted card. */
export function Glass({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.glass, style]}>{children}</View>;
}

export function SectionTitle({ icon, children }: { icon?: string; children: string }) {
  return (
    <Text style={styles.section}>
      {icon ? `${icon}  ` : ''}
      {children.toUpperCase()}
    </Text>
  );
}

/** sample: this screen's data is sample data even when the rest of the app uses the backend. */
export function SampleBanner({ sample = false }: { sample?: boolean }) {
  if (!USE_MOCK && !sample) {
    return null;
  }
  return (
    <View style={styles.banner}>
      <Text style={styles.bannerText}>● Bản khung · dữ liệu mẫu</Text>
    </View>
  );
}

export function Pill({ label, color, dark = true }: { label: string; color: string; dark?: boolean }) {
  return (
    <View style={[styles.pill, { backgroundColor: color }]}>
      <Text style={[styles.pillText, { color: dark ? text.dark : text.primary }]}>{label}</Text>
    </View>
  );
}

// US4.1: "Thấp" reads as "cần kiểm tra" and never uses the red warning colour
const RELIABILITY: Record<Reliability, { label: string; color: string }> = {
  high: { label: 'Tin cậy cao', color: pmColors.good },
  medium: { label: 'Tin cậy trung bình', color: pmColors.moderate },
  low: { label: 'Tin cậy thấp – cần kiểm tra', color: pmColors.none },
};

export function ReliabilityPill({ level }: { level: Reliability | null }) {
  if (!level) {
    return null;
  }
  return (
    <View style={styles.outlinePill}>
      <View style={[styles.dot, { backgroundColor: RELIABILITY[level].color }]} />
      <Text style={styles.outlineText}>{RELIABILITY[level].label}</Text>
    </View>
  );
}

/** US4.1: one plain-language line saying why the reading has this reliability level. */
export function ReliabilityReason({ reason }: { reason: string | null }) {
  if (!reason) {
    return null;
  }
  return <Text style={styles.reliabilityReason}>{reason}</Text>;
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipOn]}>
      <Text
        numberOfLines={1}
        textBreakStrategy="simple"
        style={[styles.chipText, selected && styles.chipTextOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** PM2.5 gauge: colour ramp with a marker that slides to the value. */
export function PmGauge({ value }: { value: number | null }) {
  const [width, setWidth] = useState(0);
  const grow = useGrow(250, 1200);
  const ratio = value === null ? 0 : Math.min(1, value / PM_SCALE_MAX);
  const translateX = grow.interpolate({ inputRange: [0, 1], outputRange: [0, Math.max(0, ratio * width - 9)] });
  return (
    <View>
      <View style={styles.gaugeTrack} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {value !== null ? (
          <Animated.View
            style={[styles.gaugeMarker, { borderColor: pm25Level(value).color, transform: [{ translateX }] }]}
          />
        ) : null}
      </View>
      <View style={styles.gaugeLabels}>
        {[0, 25, 50, 80, 150].map(l => (
          <Text
            key={l}
            style={[
              styles.gaugeLabel,
              l === PM_SCALE_MAX ? styles.gaugeLabelEnd : { left: Math.max(0, (l / PM_SCALE_MAX) * width - 6) },
            ]}>
            {l === PM_SCALE_MAX ? `${l}+` : l}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Bar({
  value,
  max,
  height,
  index,
  forecast,
}: {
  value: number;
  max: number;
  height: number;
  index: number;
  forecast: boolean;
}) {
  // Long charts (7 days = 168 bars) would take seconds to finish if every bar waited its turn
  const grow = useGrow(80 + Math.min(index, 30) * 22, 700);
  const color = pm25Level(value).color;
  return (
    <Animated.View
      style={[
        styles.bar,
        { height: Math.max(3, (value / max) * height), transform: [{ scaleY: grow }] },
        forecast
          ? // Forecast: hollow bar with a dashed outline, so it never looks like a measurement
            [styles.barForecast, { borderColor: color }]
          : { backgroundImage: `linear-gradient(180deg, ${color} 0%, rgba(255,255,255,0.25) 100%)` },
      ]}
    />
  );
}

/** Hours to mark under a chart (US5.1): every hour in [from, to] gets a dot of that colour. */
export interface ChartMark {
  from: string;
  to: string;
  color: string;
}

/** The colour of the first mark covering the hour starting at `time`, if any. */
export function markColorAt(time: string, marks: ChartMark[]): string | null {
  const t = new Date(time).getTime();
  const hit = marks.find(m => new Date(m.from).getTime() <= t && t <= new Date(m.to).getTime());
  return hit ? hit.color : null;
}

/** Small legend: solid bar = measured, dashed outline = forecast. */
export function ChartLegend() {
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.legendSwatch, styles.legendSolid]} />
        <Text style={styles.legendText}>Số đo</Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.legendSwatch, styles.legendDashed]} />
        <Text style={styles.legendText}>Dự báo</Text>
      </View>
    </View>
  );
}

/** Warns that the nearest station is far from the chosen place (T2.1-4). */
export function FarWarning({ km }: { km: number }) {
  if (km <= FAR_STATION_KM) {
    return null;
  }
  return (
    <View style={styles.warn}>
      <Text style={styles.warnText}>
        ⚠️ Trạm cách {km} km (xa hơn {FAR_STATION_KM} km), số liệu có thể không phản ánh không khí nơi bạn chọn.
      </Text>
    </View>
  );
}

// A missing hour leaves an empty slot: the chart must never imply data that does not exist
export function BarChart({
  data,
  height = 120,
  variant = 'observed',
  marks = [],
  axisLabel = vnTime,
}: {
  data: SeriesPoint[];
  height?: number;
  variant?: 'observed' | 'forecast';
  marks?: ChartMark[];
  axisLabel?: (iso: string) => string;
}) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  useEffect(() => {
    setSelectedIdx(null);
  }, [data]);

  if (data.length === 0) {
    return <Text style={styles.chartEmpty}>Không có dữ liệu</Text>;
  }
  const max = Math.max(1, ...data.map(p => p.value ?? 0));
  const ticks = [0, Math.floor(data.length / 3), Math.floor((2 * data.length) / 3), data.length - 1];
  const selected = selectedIdx !== null && selectedIdx < data.length ? data[selectedIdx] : null;
  const selectedMark = selected ? markColorAt(selected.time, marks) : null;
  const selectedLevel = selected ? pm25Level(selected.value) : null;

  return (
    <View>
      {selected ? (
        <View style={styles.tooltip} accessibilityLiveRegion="polite">
          <View style={styles.tooltipRow}>
            <Text style={styles.tooltipTime}>
              {vnTime(selected.time)} · {vnDay(selected.time, true)} · {variant === 'forecast' ? 'Dự báo' : 'Số đo'}
            </Text>
            <Pressable onPress={() => setSelectedIdx(null)} accessibilityLabel="Đóng chi tiết giờ">
              <Text style={styles.tooltipClose}>✕</Text>
            </Pressable>
          </View>
          <View style={styles.tooltipRow}>
            <Text style={[styles.tooltipValue, selectedLevel ? { color: selectedLevel.color } : null]}>
              {selected.value === null
                ? 'Không có dữ liệu'
                : `${String(Math.round(selected.value * 10) / 10).replace('.', ',')} µg/m³ · ${selectedLevel?.label ?? ''}`}
            </Text>
            {selectedMark ? <Text style={styles.tooltipFlag}>⚠️ Bất thường</Text> : null}
          </View>
        </View>
      ) : (
        <Text style={styles.chartHint}>Chạm vào cột bất kỳ để xem số liệu từng giờ</Text>
      )}
      <View style={[styles.chart, { height }]}>
        {data.map((p, i) => {
          const isSelected = i === selectedIdx;
          return (
            <Pressable
              key={p.time}
              onPress={() => setSelectedIdx(prev => (prev === i ? null : i))}
              accessibilityRole="button"
              accessibilityLabel={`${vnTime(p.time)}, ${p.value === null ? 'không có dữ liệu' : `${Math.round(p.value)} microgam`}`}
              style={[styles.barSlot, isSelected && styles.barSlotSelected]}>
              {p.value !== null ? (
                <Bar value={p.value} max={max} height={height} index={i} forecast={variant === 'forecast'} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {marks.length > 0 ? (
        <View style={styles.markRow} accessibilityLabel="Các giờ có bất thường được đánh dấu bằng chấm màu">
          {data.map(p => {
            const color = markColorAt(p.time, marks);
            return (
              <View key={p.time} style={styles.markSlot}>
                {color ? <View style={[styles.markDot, { backgroundColor: color }]} /> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <View style={styles.axis}>
        {ticks.map(i => (
          <Text key={i} style={styles.axisText}>
            {axisLabel(data[i].time)}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartEmpty: { fontSize: 13, color: text.secondary, paddingVertical: 24, textAlign: 'center' },
  glass: {
    backgroundColor: glass.bg,
    borderColor: glass.border,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 24,
    padding: 18,
    marginHorizontal: 16,
    marginBottom: 14,
    boxShadow: '0 8px 24px rgba(0,0,0,0.18)',
  },
  section: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: text.faint,
    marginBottom: 10,
  },
  banner: {
    alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  bannerText: { fontSize: 11, fontWeight: '600', color: text.secondary, letterSpacing: 0.3 },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, alignSelf: 'flex-start' },
  pillText: { fontSize: 12, fontWeight: '800' },
  outlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: glass.border,
    backgroundColor: glass.highlight,
  },
  outlineText: { fontSize: 12, fontWeight: '600', color: text.primary },
  reliabilityReason: { fontSize: 12, lineHeight: 17, color: text.secondary, marginTop: 8 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: glass.border,
    backgroundColor: glass.bg,
    marginRight: 8,
    marginBottom: 8,
    flexShrink: 0,
  },
  chipOn: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  chipText: { fontSize: 14, color: text.primary, fontWeight: '600' },
  chipTextOn: { color: text.dark, fontWeight: '700' },
  gaugeTrack: { height: 8, borderRadius: 4, backgroundImage: pmRamp, justifyContent: 'center' },
  gaugeMarker: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 4,
    boxShadow: '0 2px 8px rgba(0,0,0,0.35)',
  },
  gaugeLabels: { height: 16, marginTop: 6 },
  gaugeLabel: { position: 'absolute', fontSize: 10, color: text.faint },
  gaugeLabelEnd: { right: 0 },
  chart: { flexDirection: 'row', alignItems: 'flex-end' },
  chartHint: { fontSize: 11, color: text.faint, marginBottom: 8 },
  tooltip: {
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  tooltipRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tooltipTime: { fontSize: 11, color: text.secondary, fontWeight: '600' },
  tooltipClose: { fontSize: 13, color: text.faint, paddingHorizontal: 4 },
  tooltipValue: { fontSize: 15, fontWeight: '800', color: text.primary, marginTop: 2 },
  tooltipFlag: { fontSize: 11, fontWeight: '700', color: pmColors.moderate, marginTop: 2 },
  barSlot: { flex: 1, marginHorizontal: 1.5, justifyContent: 'flex-end', height: '100%', borderRadius: 4 },
  barSlotSelected: { backgroundColor: 'rgba(255,255,255,0.18)' },
  bar: { borderRadius: 4, transformOrigin: 'bottom' },
  axis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  markRow: { flexDirection: 'row', height: 10, marginTop: 4 },
  markSlot: { flex: 1, marginHorizontal: 1.5, alignItems: 'center', justifyContent: 'center' },
  markDot: { width: 7, height: 7, borderRadius: 4 },
  axisText: { fontSize: 11, color: text.faint },
  barForecast: { borderWidth: 1.5, borderStyle: 'dashed', backgroundColor: 'rgba(255,255,255,0.08)' },
  legend: { flexDirection: 'row', gap: 16, marginBottom: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 3 },
  legendSolid: { backgroundColor: pmColors.moderate },
  legendDashed: { borderWidth: 1.5, borderStyle: 'dashed', borderColor: pmColors.moderate },
  legendText: { fontSize: 11, color: text.secondary },
  warn: {
    backgroundColor: 'rgba(250,204,21,0.16)',
    borderColor: 'rgba(250,204,21,0.45)',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginTop: 12,
  },
  warnText: { fontSize: 12, lineHeight: 17, color: text.primary },
});
