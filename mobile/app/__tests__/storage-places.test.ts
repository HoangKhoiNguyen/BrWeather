import { addSavedPlace, MAX_SAVED_PLACES } from '../src/location';
import { missingText } from '../src/components/AdviceCard';
import { profileLabel } from '../src/profile';
import { getDeviceId, uuidV4 } from '../src/storage';

describe('saved places (US1.4)', () => {
  const p = (i: number) => ({ name: `P${i}`, lat: 21 + i / 100, lon: 105.8 });

  test('at most 5, with a name', () => {
    let list = [p(0), p(1), p(2), p(3)];
    list = addSavedPlace(list, p(4));
    expect(list).toHaveLength(MAX_SAVED_PLACES);
    expect(() => addSavedPlace(list, p(5))).toThrow(/tối đa 5/);
    expect(() => addSavedPlace([], { ...p(0), name: '   ' })).toThrow(/đặt tên/);
  });

  test('saving the same point again renames it instead of adding a copy', () => {
    const list = addSavedPlace([p(0)], { ...p(0), name: '  Nhà ' });
    expect(list).toEqual([{ ...p(0), name: 'Nhà' }]);
  });
});

describe('device id (US7.1)', () => {
  test('uuid v4 format', () => {
    expect(uuidV4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  test('created once and then reused', async () => {
    const first = await getDeviceId();
    expect(await getDeviceId()).toBe(first);
  });
});

describe('advice texts (US6.2, US6.3)', () => {
  test('missing topics are said, never shown as all good', () => {
    expect(missingText([])).toBeNull();
    expect(missingText(['air', 'uv'])).toBe(
      'Không đủ dữ liệu về không khí, tia UV, nên chưa có khuyến cáo cho phần này.',
    );
  });

  test('profile labels', () => {
    expect(profileLabel(null)).toBe('Không thuộc nhóm nào');
    expect(profileLabel('cardio_respiratory')).toBe('Người có bệnh hô hấp hoặc tim mạch');
  });
});
