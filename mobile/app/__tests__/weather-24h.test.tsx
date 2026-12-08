import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Text } from 'react-native';

import WeatherScreen from '../src/screens/WeatherScreen';
import type { Weather } from '../src/api/types';

jest.mock('../src/components/anim', () => {
  const ReactForMock = require('react');
  const { Animated, View } = require('react-native');
  const Wrapper = ({ children }: { children: React.ReactNode }) => ReactForMock.createElement(View, null, children);
  return {
    FadeIn: Wrapper,
    PressScale: Wrapper,
    Pulse: Wrapper,
    useCountUp: (value: number | null) => String(value),
    useGrow: () => new Animated.Value(1),
  };
});

// 23:00, 00:00 and 01:00 in Vietnam; the API always sends UTC timestamps.
const weather: Weather = {
  fetchedAt: '2026-12-08T15:00:00Z',
  source: 'Open-Meteo',
  kind: 'modelled',
  current: {
    temperatureC: 25,
    apparentC: 26,
    humidityPct: 80,
    precipitationMm: 0,
    windKmh: 5,
    windDirectionDeg: 90,
    uvIndex: 0,
    weatherCode: 2,
  },
  hourly: [
    { time: '2026-12-08T16:00:00Z', temperatureC: 24, precipitationProbPct: 20, precipitationMm: 0, windKmh: 4, windDirectionDeg: 90, weatherCode: 2, flags: [] },
    { time: '2026-12-08T17:00:00Z', temperatureC: null, precipitationProbPct: null, precipitationMm: null, windKmh: null, windDirectionDeg: null, weatherCode: null, flags: [] },
    { time: '2026-12-08T18:00:00Z', temperatureC: 23, precipitationProbPct: 0, precipitationMm: 0, windKmh: 3, windDirectionDeg: 90, weatherCode: 1, flags: [] },
  ],
  daily: [
    { date: '2026-12-08', maxC: 28, minC: 22, precipitationMm: 0, precipitationProbMaxPct: 20, weatherCode: 2, sunrise: null, sunset: null, flags: [] },
  ],
};

describe('US1.2 fixed 24-hour API payloads', () => {
  let view: ReactTestRenderer.ReactTestRenderer;

  beforeEach(() => {
    jest.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-12-08T15:00:00Z'));
    (globalThis.fetch as jest.Mock).mockReset();
  });

  afterEach(() => {
    ReactTestRenderer.act(() => view?.unmount());
    jest.restoreAllMocks();
  });

  test('marks the Vietnam midnight boundary and keeps missing values distinct from zero', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => weather });

    await ReactTestRenderer.act(async () => {
      view = ReactTestRenderer.create(<WeatherScreen />);
    });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/weather?lat=21.0285&lon=105.8542'),
      expect.objectContaining({ signal: expect.anything() }),
    );
    const labels = view!.root.findAllByType(Text).map(node =>
      Array.isArray(node.props.children) ? node.props.children.join('') : String(node.props.children),
    );
    expect(labels).toContain('00:00');
    expect(labels).toContain('Thứ 4');
    expect(labels).toContain('💧–');
    expect(labels).toContain('💧0%');
    expect(view!.root.findAll(node => node.props.accessibilityLabel === '00:00, khả năng có mưa không rõ phần trăm').length).toBeGreaterThan(0);
  });

  test('shows an error when the weather API rejects the request', async () => {
    (globalThis.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 503 });

    await ReactTestRenderer.act(async () => {
      view = ReactTestRenderer.create(<WeatherScreen />);
    });

    const labels = view!.root.findAllByType(Text).map(node =>
      Array.isArray(node.props.children) ? node.props.children.join('') : String(node.props.children),
    );
    expect(labels.join(' ')).toContain('Chưa có dữ liệu thời tiết cho Trung tâm Hà Nội');
  });
});
