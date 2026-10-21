import { describe, expect, it } from 'vitest';
import ko from '../../src/i18n/ko.json';
import en from '../../src/i18n/en.json';
import { toAppLanguage } from '../../src/i18n';

function flatKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => flatKeys(v, prefix ? `${prefix}.${k}` : k));
}

describe('i18n 사전', () => {
  it('ko 와 en 의 키가 같다', () => {
    expect(flatKeys(ko).sort()).toEqual(flatKeys(en).sort());
  });

  it('헤더에 쓰는 키가 있다', () => {
    const keys = new Set(flatKeys(ko));
    for (const k of [
      'app.title',
      'app.lastUpdated',
      'nav.competition',
      'nav.match',
      'nav.team',
      'nav.player',
      'lang.koShort',
      'lang.enShort',
      'theme.toDark',
      'theme.toLight',
    ]) {
      expect(keys.has(k), k).toBe(true);
    }
  });
});

describe('toAppLanguage', () => {
  it('ko 계열은 ko, 그 외는 en', () => {
    expect(toAppLanguage('ko')).toBe('ko');
    expect(toAppLanguage('ko-KR')).toBe('ko');
    expect(toAppLanguage('en-US')).toBe('en');
    expect(toAppLanguage('ja')).toBe('en');
    expect(toAppLanguage(undefined)).toBe('en');
  });
});
