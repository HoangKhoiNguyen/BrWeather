import { MAX_WATCHED, addWatched } from '../src/screens/AlertsScreen';

describe('watched places (US7.1)', () => {
  const p = (i: number) => ({ label: `Nơi ${i}`, lat: 21 + i / 100, lon: 105.8 });

  test('the place being viewed is added with a default threshold of 50 and forecast alerts on', () => {
    const [s] = addWatched([], p(1));
    expect(s).toEqual({ id: null, label: 'Nơi 1', lat: 21.01, lon: 105.8, pm25Threshold: 50, useForecast: true, enabled: true });
  });

  test('no duplicates and at most 5', () => {
    let list = addWatched([], p(0));
    expect(addWatched(list, p(0))).toHaveLength(1);
    for (let i = 1; i < 8; i++) {
      list = addWatched(list, p(i));
    }
    expect(list).toHaveLength(MAX_WATCHED);
  });
});
