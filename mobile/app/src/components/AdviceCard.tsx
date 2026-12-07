import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { getAdvice } from '../api/client';
import type { Advice } from '../api/types';
import { useLocation } from '../location';
import { profileLabel, useProfile } from '../profile';
import { pmColors, text } from '../theme';
import { PressScale } from './anim';
import { Glass, SectionTitle } from './ui';

const TOPIC_ICON: Record<string, string> = { air: '😷', rain: '☔', heat: '🌡️', uv: '🕶️' };
const TOPIC_NAME: Record<string, string> = { air: 'không khí', rain: 'mưa', heat: 'nắng nóng', uv: 'tia UV' };

/** "Không đủ dữ liệu về không khí, mưa" for the topics without any data (never shown as "all good"). */
export function missingText(topics: string[]): string | null {
  if (topics.length === 0) {
    return null;
  }
  return `Không đủ dữ liệu về ${topics.map(t => TOPIC_NAME[t] ?? t).join(', ')}, nên chưa có khuyến cáo cho phần này.`;
}

/** US6.2 / US6.3: what to do now, each item with the number that led to it. */
export function AdviceCard({ onOpenSettings }: { onOpenSettings: () => void }) {
  const { place } = useLocation();
  const { profile } = useProfile();
  const [advice, setAdvice] = useState<Advice | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    setAdvice(null);
    setError(false);
    getAdvice(place.lat, place.lon, profile).then(setAdvice, () => setError(true));
  }, [place, profile]);

  return (
    <Glass>
      <SectionTitle icon="✨">Nên làm gì</SectionTitle>
      <PressScale onPress={onOpenSettings} accessibilityLabel="Đổi nhóm nhạy cảm" style={styles.profile}>
        <Text style={styles.profileText}>
          👤 {profile ? `Khuyến cáo cho: ${profileLabel(profile)}` : 'Khuyến cáo chung'} · <Text style={styles.link}>Đổi</Text>
        </Text>
      </PressScale>
      {error ? <Text style={styles.body}>Không tải được khuyến cáo. Kéo xuống để thử lại.</Text> : null}
      {!advice && !error ? <ActivityIndicator color="#fff" style={styles.loading} /> : null}
      {advice ? (
        <>
          {advice.recommendations.length === 0 && advice.missingTopics.length < 4 ? (
            <Text style={styles.body}>Chưa có điều gì cần lưu ý theo số liệu hiện có.</Text>
          ) : null}
          {advice.recommendations.map(r => (
            <View key={r.id} style={styles.item}>
              <Text style={styles.icon}>{TOPIC_ICON[r.topic] ?? '•'}</Text>
              <View style={styles.itemText}>
                <Text style={styles.message}>{r.message}</Text>
                <Text style={styles.evidence}>{r.evidence}</Text>
              </View>
            </View>
          ))}
          {missingText(advice.missingTopics) ? <Text style={styles.missing}>{missingText(advice.missingTopics)}</Text> : null}
          <Text style={styles.note}>
            {advice.station ? `PM2.5 từ trạm ${advice.station.name} (${advice.station.distanceKm} km, OpenAQ). ` : ''}
            Thời tiết theo dự báo Open-Meteo. {advice.disclaimer}
          </Text>
        </>
      ) : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  profile: { marginBottom: 8 },
  profileText: { fontSize: 12, color: text.secondary },
  link: { color: text.primary, fontWeight: '700' },
  loading: { marginVertical: 16 },
  body: { fontSize: 15, lineHeight: 22, color: text.primary },
  item: { flexDirection: 'row', gap: 10, paddingVertical: 7 },
  icon: { fontSize: 20, width: 26 },
  itemText: { flex: 1 },
  message: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: text.primary },
  evidence: { fontSize: 12, color: text.secondary, marginTop: 2 },
  missing: { fontSize: 12, color: pmColors.moderate, marginTop: 6 },
  note: { fontSize: 11, color: text.faint, marginTop: 10, lineHeight: 16 },
});
