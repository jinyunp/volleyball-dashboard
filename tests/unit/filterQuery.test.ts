import { describe, expect, it } from 'vitest';
import {
  filterKey,
  normalizeFilters,
  parseFilterQuery,
  writeFilterQuery,
} from '../../src/state/filterQuery';

const q = (s: string) => new URLSearchParams(s);

describe('필터 ↔ URL 쿼리', () => {
  it('docs/06 §2 예시를 읽는다', () => {
    expect(
      parseFilterQuery(
        q('set=1,2&rot=3&phase=sideout&score=after20&opp=TJ&from=2026-10-01&to=2026-10-31'),
      ),
    ).toEqual({
      sets: [1, 2],
      rotations: [3],
      phase: 'sideout',
      scoreState: 'after20',
      opponents: ['TJ'],
      dateRange: ['2026-10-01', '2026-10-31'],
    });
  });

  it('왕복하면 같은 쿼리', () => {
    const s =
      'round=1%2C2&set=1%2C2&rot=3&phase=sideout&score=after20&opp=TJ&from=2026-10-01&to=2026-10-31';
    expect(writeFilterQuery(q(''), parseFilterQuery(q(s))).toString()).toBe(s);
  });

  it('라운드: ?round=2,1 → [1, 2], 잘못된 값은 버린다', () => {
    expect(parseFilterQuery(q('round=2,1,0,x'))).toEqual({ rounds: [1, 2] });
    // 포스트시즌은 정규 라운드 뒤, 준PO → PO → 챔프전 순
    expect(parseFilterQuery(q('round=CH,po,6,SPO'))).toEqual({ rounds: [6, 'SPO', 'PO', 'CH'] });
  });

  it('잘못된 값은 버리고, 중복·순서는 정리한다', () => {
    expect(parseFilterQuery(q('set=3,1,1,9,x&rot=0,7&phase=foo&score=&from=2026-1-1'))).toEqual({
      sets: [1, 3],
    });
  });

  it('필터가 아닌 쿼리는 유지하고, 빈 필터는 지운다', () => {
    const out = writeFilterQuery(q('c=c_1&set=2&rot=4'), { sets: [], rotations: [5] });
    expect(out.toString()).toBe('c=c_1&rot=5');
  });

  it('기간은 한쪽만 있어도 된다', () => {
    expect(parseFilterQuery(q('to=2026-10-31'))).toEqual({ dateRange: ['', '2026-10-31'] });
    expect(writeFilterQuery(q(''), { dateRange: ['', '2026-10-31'] }).toString()).toBe(
      'to=2026-10-31',
    );
  });

  it('선발 라인업: 왕복하고, 형식이 틀리면 버린다', () => {
    const lineup = 'H26:A-1|H26:#2|H26:C|H26:D';
    const out = writeFilterQuery(q('c=c_1'), { lineup });
    expect(parseFilterQuery(q(out.toString()))).toEqual({ lineup });
    expect(writeFilterQuery(out, {}).toString()).toBe('c=c_1');
    expect(parseFilterQuery(q('lineup=abc'))).toEqual({});
  });

  it('normalizeFilters / filterKey: 같은 의미면 같은 키', () => {
    expect(normalizeFilters({ sets: [2, 1], opponents: [], phase: undefined })).toEqual({
      sets: [1, 2],
    });
    expect(filterKey({ sets: [2, 1] })).toBe(filterKey({ sets: [1, 2], rotations: [] }));
  });
});
