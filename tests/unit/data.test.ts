import { afterEach, describe, expect, it, vi } from 'vitest';
import { DataNotFoundError, fetchJson, SchemaMismatchError } from '../../src/data/fetchJson';
import { competitionUrl, indexUrl, matchUrl } from '../../src/data/paths';
import { pickDefaultCompetition } from '../../src/data/queries';
import type { CompetitionMeta, DataIndex } from '../../src/engine/types';

const respond = (status: number, body: string) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status })),
  );

afterEach(() => vi.unstubAllGlobals());

describe('paths', () => {
  it('테스트(개발) 모드에서는 /data-dev, 나머지는 generatedAt 버전', () => {
    expect(indexUrl()).toBe('/data-dev/index.json');
    expect(matchUrl('20261002-OK26-JT26-2', '2026-10-21T02:40:00Z')).toBe(
      '/data-dev/matches/20261002-OK26-JT26-2.json?v=2026-10-21T02%3A40%3A00Z',
    );
    expect(competitionUrl('c_1', 'x')).toBe('/data-dev/competitions/c_1.json?v=x');
  });
});

describe('fetchJson', () => {
  it('schemaVersion 1 이면 그대로', async () => {
    respond(200, '{"schemaVersion":1,"a":2}');
    await expect(fetchJson('/x')).resolves.toEqual({ schemaVersion: 1, a: 2 });
  });
  it('다른 schemaVersion → SchemaMismatchError', async () => {
    respond(200, '{"schemaVersion":2}');
    await expect(fetchJson('/x')).rejects.toBeInstanceOf(SchemaMismatchError);
  });
  it('404 또는 JSON 아님(개발 서버의 index.html) → DataNotFoundError', async () => {
    respond(404, '');
    await expect(fetchJson('/x')).rejects.toBeInstanceOf(DataNotFoundError);
    respond(200, '<!doctype html>');
    await expect(fetchJson('/x')).rejects.toBeInstanceOf(DataNotFoundError);
  });
});

describe('pickDefaultCompetition', () => {
  const comp = (id: string, last: string | null, order?: number): CompetitionMeta => ({
    id,
    name: id,
    matchIds: [],
    dateRange: last ? ['2026-01-01', last] : null,
    ...(order !== undefined && { order }),
  });
  const index = (competitions: CompetitionMeta[]) => ({ competitions }) as DataIndex;

  it('order 가 있으면 우선, 없으면 최근 경기 순', () => {
    expect(pickDefaultCompetition(index([comp('a', '2026-10-01'), comp('b', '2026-10-09')]))).toBe(
      'b',
    );
    expect(
      pickDefaultCompetition(index([comp('a', '2026-10-01', 1), comp('b', '2026-10-09')])),
    ).toBe('a');
    expect(pickDefaultCompetition(index([]))).toBeNull();
  });
});
