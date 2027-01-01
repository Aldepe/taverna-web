import { longDay, today } from './days';

describe('a day', () => {
  it('only says its year when it is another one', () => {
    expect(longDay('2027-01-09', new Date(2027, 5, 1))).toBe('sábado, 9 de enero');
    expect(longDay('2027-01-09', new Date(2026, 11, 31))).toBe('sábado, 9 de enero de 2027');
  });

  it('is the one of this device', () => {
    expect(today(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect(today(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
  });
});
