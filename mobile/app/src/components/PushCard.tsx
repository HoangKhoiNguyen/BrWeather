import React, { useEffect, useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';

import { PUSH_MESSAGE, disablePush, enablePush, isPushOn, testPush } from '../push';
import { pmColors, text } from '../theme';
import { PressScale } from './anim';
import { Glass, SectionTitle } from './ui';

const TRACK = { false: 'rgba(255,255,255,0.25)', true: pmColors.good };

const TEST_MESSAGE: Record<string, string> = {
  SENT: 'Đã gửi thông báo thử. Thoát app để xem nó hiện trên điện thoại.',
  INVALID_TOKEN: 'Máy chủ chưa có mã nhận thông báo của máy này. Tắt rồi bật lại.',
  FAILED: 'Máy chủ không gửi được, thử lại sau.',
  DISABLED: 'Máy chủ chưa bật gửi thông báo đẩy. Cảnh báo vẫn hiện trong app.',
};

/** US7.2 (T7.2-1): turn push on or off for this phone, and send a test notification. */
export function PushCard() {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    isPushOn().then(setOn);
  }, []);

  const toggle = async (want: boolean) => {
    setBusy(true);
    if (want) {
      const r = await enablePush();
      setOn(r === 'on');
      setMsg(PUSH_MESSAGE[r]);
    } else {
      await disablePush();
      setOn(false);
      setMsg('Đã tắt. Cảnh báo chỉ hiện khi bạn mở app.');
    }
    setBusy(false);
  };

  const test = () => {
    setMsg(null);
    testPush().then(
      r => setMsg(TEST_MESSAGE[r.result] ?? TEST_MESSAGE.FAILED),
      () => setMsg(TEST_MESSAGE.FAILED),
    );
  };

  return (
    <Glass>
      <View style={styles.head}>
        <SectionTitle icon="📲">Thông báo đẩy</SectionTitle>
        <Switch accessibilityLabel="Bật thông báo đẩy" value={on} disabled={busy} onValueChange={v => {
          toggle(v);
        }} trackColor={TRACK} thumbColor="#FFFFFF" />
      </View>
      <Text style={styles.body}>
        Nhận cảnh báo kể cả khi không mở app. Cùng một cảnh báo chỉ gửi một lần trong 60 phút.
      </Text>
      {on ? (
        <PressScale onPress={test} accessibilityLabel="Gửi thông báo thử" style={styles.btn}>
          <Text style={styles.btnText}>Gửi thông báo thử</Text>
        </PressScale>
      ) : null}
      {msg ? <Text style={styles.note}>{msg}</Text> : null}
    </Glass>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  body: { fontSize: 13, lineHeight: 19, color: text.secondary },
  btn: { alignSelf: 'flex-start', marginTop: 10, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)' },
  btnText: { fontSize: 13, fontWeight: '700', color: text.primary },
  note: { fontSize: 12, lineHeight: 17, color: text.faint, marginTop: 8 },
});
