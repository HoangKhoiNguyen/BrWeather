import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { saveSubscriptions } from '../api/client';
import { FadeIn, PressScale } from '../components/anim';
import { Chip, Glass, SectionTitle } from '../components/ui';
import { DEFAULT_PLACE, DISTRICTS, useLocation } from '../location';
import type { Place } from '../location';
import { PROFILES, useProfile } from '../profile';
import type { Profile } from '../profile';
import { KEYS, writeJSON } from '../storage';
import { glass, pmColors, text } from '../theme';

const TRACK = { false: 'rgba(255,255,255,0.25)', true: pmColors.good };

/**
 * 30-second first-launch setup (no login, no forced GPS):
 * Pick home area + optional sensitive group + auto-create first PM2.5 alert subscription.
 */
export default function OnboardingScreen({ onDone }: { onDone: () => void }) {
  const { setPlace } = useLocation();
  const { setProfile } = useProfile();
  const [selectedPlace, setSelectedPlace] = useState<Place>(DEFAULT_PLACE);
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [autoAlert, setAutoAlert] = useState(true);
  const [saving, setSaving] = useState(false);

  const recommendedThreshold = selectedProfile !== null ? 35 : 50;

  const finish = async (applySelections: boolean) => {
    setSaving(true);
    if (applySelections) {
      setPlace(selectedPlace);
      setProfile(selectedProfile);
      if (autoAlert) {
        await saveSubscriptions([
          {
            id: null,
            label: selectedPlace.label.slice(0, 40),
            lat: selectedPlace.lat,
            lon: selectedPlace.lon,
            pm25Threshold: recommendedThreshold,
            useForecast: true,
            enabled: true,
          },
        ]).catch(() => {});
      }
    }
    await writeJSON(KEYS.onboarded, true).catch(() => {});
    setSaving(false);
    onDone();
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <FadeIn style={styles.hero}>
        <Text style={styles.brand}>brWeather</Text>
        <Text style={styles.subtitle}>Trợ lý 5 giây trước khi ra khỏi nhà cho người Hà Nội</Text>
        <Text style={styles.desc}>Thiết lập nhanh trong 30 giây — không cần đăng nhập, không thu thập vị trí chạy nền.</Text>
      </FadeIn>

      <FadeIn delay={80}>
        <Glass>
          <SectionTitle icon="📍">1. Khu vực bạn sinh sống</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.strip}>
            {[DEFAULT_PLACE, ...DISTRICTS].map(p => (
              <Chip
                key={p.label}
                label={p.label}
                selected={p.label === selectedPlace.label}
                onPress={() => setSelectedPlace(p)}
              />
            ))}
          </ScrollView>
          <Text style={styles.note}>Bạn có thể dùng GPS hoặc chấm chính xác nhà trên bản đồ sau trong mục Đổi địa điểm.</Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={140}>
        <Glass>
          <SectionTitle icon="👤">2. Nhóm nhạy cảm (tùy chọn)</SectionTitle>
          <View style={styles.chips}>
            {PROFILES.map(p => (
              <Chip
                key={p.label}
                label={p.label}
                selected={p.id === selectedProfile}
                onPress={() => setSelectedProfile(p.id)}
              />
            ))}
          </View>
          <Text style={styles.note}>Chỉ lưu trên điện thoại này để điều chỉnh khuyến cáo bụi mịn phù hợp hơn.</Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={200}>
        <Glass>
          <View style={styles.row}>
            <View style={styles.rowText}>
              <SectionTitle icon="🔔">3. Theo dõi cảnh báo PM2.5</SectionTitle>
              <Text style={styles.body}>
                Tự động báo trong app khi PM2.5 tại “{selectedPlace.label}” vượt {recommendedThreshold} µg/m³.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Tự động theo dõi cảnh báo PM2.5"
              value={autoAlert}
              onValueChange={setAutoAlert}
              trackColor={TRACK}
              thumbColor="#FFFFFF"
            />
          </View>
        </Glass>
      </FadeIn>

      <FadeIn delay={260} style={styles.actions}>
        <PressScale
          onPress={() => finish(true)}
          accessibilityLabel="Bắt đầu sử dụng"
          style={styles.primaryBtn}>
          {saving ? <ActivityIndicator color="#0B1530" /> : <Text style={styles.primaryText}>Bắt đầu sử dụng</Text>}
        </PressScale>
        <PressScale onPress={() => finish(false)} accessibilityLabel="Bỏ qua thiết lập" style={styles.skipBtn}>
          <Text style={styles.skipText}>Bỏ qua</Text>
        </PressScale>
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 60 },
  hero: { alignItems: 'center', paddingTop: 28, paddingBottom: 16, paddingHorizontal: 24 },
  brand: { fontSize: 34, fontWeight: '800', color: text.primary },
  subtitle: { fontSize: 16, fontWeight: '600', color: '#8FD3FF', textAlign: 'center', marginTop: 6 },
  desc: { fontSize: 12, color: text.secondary, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  strip: { marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1 },
  body: { fontSize: 14, lineHeight: 20, color: text.primary },
  note: { fontSize: 11, lineHeight: 16, color: text.faint, marginTop: 6 },
  actions: { paddingHorizontal: 16, marginTop: 6, gap: 10 },
  primaryBtn: {
    paddingVertical: 15,
    borderRadius: 18,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    boxShadow: '0 8px 22px rgba(0,0,0,0.25)',
  },
  primaryText: { fontSize: 16, fontWeight: '800', color: text.dark },
  skipBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: glass.border,
  },
  skipText: { fontSize: 14, fontWeight: '600', color: text.secondary },
});
