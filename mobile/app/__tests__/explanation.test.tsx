import React from 'react';
import { Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';

import { AnomalyExplanation } from '../src/components/AnomalyExplanation';

jest.mock('../src/api/client', () => ({
  explainAnomaly: jest.fn(async (id: number) => ({
    schema_version: 'explanation-output/1',
    anomaly_id: id,
    text: 'Câu một. Câu hai. Câu ba.',
    fallback: true,
    fallback_reason: 'llm_disabled',
    label: 'Văn bản mẫu',
    model: 'template-v1',
    issues: [],
    generated_at: '2026-12-07T09:00:00Z',
  })),
}));

test('shows the "Văn bản mẫu" label when the template is used (US6.1)', async () => {
  let r: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(<AnomalyExplanation anomalyId={7} />);
  });
  const button = r!.root.findAllByProps({ accessibilityLabel: 'Giải thích bất thường này' })[0];
  await ReactTestRenderer.act(async () => {
    button.props.onPress();
  });
  const texts = r!.root.findAllByType(Text).map(t => ([] as unknown[]).concat(t.props.children).join(''));
  expect(texts).toContain('📄 Văn bản mẫu');
  expect(texts).toContain('Câu một. Câu hai. Câu ba.');
}, 60000);
