import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { deleteDeviceData } from '../api/client';
import { FadeIn, PressScale } from '../components/anim';
import { Glass, SectionTitle } from '../components/ui';
import { PROFILES, useProfile } from '../profile';
import { clearAll } from '../storage';
import { glass, pmColors, text } from '../theme';

/** Settings (US6.3): the sensitive group, kept only on this phone. */
export default function SettingsScreen({ onDone }: { onDone: () => void }) {
  const { profile, setProfile } = useProfile();
  const [cleared, setCleared] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <PressScale onPress={onDone} accessibilityLabel="Quay lại" style={styles.back}>
          <Text style={styles.backText}>‹</Text>
        </PressScale>
        <Text style={styles.topTitle}>Cài đặt</Text>
      </View>

      <FadeIn>
        <Glass style={styles.listCard}>
          <View style={styles.padded}>
            <SectionTitle icon="👤">Nhóm nhạy cảm</SectionTitle>
            <Text style={styles.meta}>
              Nếu chọn, khuyến cáo dùng ngưỡng bụi mịn thấp hơn và nội dung riêng cho nhóm của bạn.
            </Text>
          </View>
          {PROFILES.map((p, i) => (
            <PressScale
              key={p.label}
              onPress={() => setProfile(p.id)}
              accessibilityLabel={p.label}
              style={[styles.row, i < PROFILES.length - 1 && styles.rowLine]}>
              <Text style={styles.rowText}>{p.label}</Text>
              {profile === p.id ? <Text style={styles.check}>✓</Text> : null}
            </PressScale>
          ))}
          <Text style={[styles.meta, styles.padded]}>
            Lựa chọn này chỉ lưu trên điện thoại. App không hỏi hay lưu thông tin sức khỏe nào khác.
          </Text>
        </Glass>
      </FadeIn>

      <FadeIn delay={100}>
        <Glass>
          <SectionTitle icon="🗑️">Dữ liệu trên máy</SectionTitle>
          <Text style={styles.meta}>
            Gồm nhóm nhạy cảm, địa điểm đã lưu, mã thiết bị ẩn danh, cùng các địa điểm theo dõi và cảnh báo đã lưu
            trên máy chủ cho mã đó.
          </Text>
          <PressScale
            onPress={() => {
              // Server side first (watched places and alerts of this device id), then the phone
              deleteDeviceData()
                .catch(() => {})
                .then(clearAll)
                .then(() => {
                  setProfile(null);
                  setCleared(true);
                });
            }}
            accessibilityLabel="Xóa dữ liệu trên máy"
            style={styles.clear}>
            <Text style={styles.clearText}>{cleared ? 'Đã xóa' : 'Xóa dữ liệu trên máy'}</Text>
          </PressScale>
        </Glass>
      </FadeIn>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 140 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 10, paddingBottom: 14, gap: 12 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.strong,
    borderWidth: 1,
    borderColor: glass.border,
  },
  backText: { fontSize: 28, color: text.primary, marginTop: -4 },
  topTitle: { fontSize: 22, fontWeight: '700', color: text.primary },
  listCard: { paddingHorizontal: 0, paddingBottom: 4 },
  padded: { paddingHorizontal: 18, paddingBottom: 8 },
  meta: { fontSize: 12, lineHeight: 17, color: text.secondary },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, paddingHorizontal: 18 },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: glass.border },
  rowText: { fontSize: 16, color: text.primary, flex: 1 },
  check: { fontSize: 18, fontWeight: '800', color: pmColors.good },
  clear: { marginTop: 12, alignSelf: 'flex-start', paddingVertical: 9, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1, borderColor: glass.border },
  clearText: { fontSize: 14, fontWeight: '700', color: text.primary },
});
