import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { explainAnomaly } from '../api/client';
import type { Explanation } from '../api/types';
import { text } from '../theme';
import { PressScale } from './anim';

/** US6.1 (T6.1-7): short explanation of one anomaly, labelled "Văn bản mẫu" when the template is used. */
export function AnomalyExplanation({ anomalyId }: { anomalyId: number }) {
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [result, setResult] = useState<Explanation | null>(null);

  const load = () => {
    setState('loading');
    explainAnomaly(anomalyId).then(
      r => {
        setResult(r);
        setState('idle');
      },
      () => setState('error'),
    );
  };

  if (result) {
    return (
      <View style={styles.box}>
        <Text style={styles.tag}>{result.fallback ? `📄 ${result.label ?? 'Văn bản mẫu'}` : '✨ Giải thích bởi AI'}</Text>
        <Text style={styles.body}>{result.text}</Text>
        <Text style={styles.note}>Chỉ dựa trên số liệu đo của trạm và trạm lân cận; không suy đoán nguồn gây ô nhiễm.</Text>
      </View>
    );
  }
  return (
    <PressScale onPress={load} accessibilityLabel="Giải thích bất thường này" style={styles.button}>
      {state === 'loading' ? (
        <ActivityIndicator color="#fff" />
      ) : (
        <Text style={styles.buttonText}>{state === 'error' ? 'Không tải được, thử lại' : 'Vì sao? Giải thích'}</Text>
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  button: { marginTop: 8, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  buttonText: { fontSize: 13, fontWeight: '700', color: text.primary },
  box: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  tag: { fontSize: 11, fontWeight: '800', color: text.secondary, marginBottom: 4 },
  body: { fontSize: 14, lineHeight: 20, color: text.primary },
  note: { fontSize: 10, color: text.faint, marginTop: 6 },
});
