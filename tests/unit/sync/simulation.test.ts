// 전술 시뮬레이션 즐겨찾기 반영 (관리자): public/data/simulation.json 커밋 1개
import { describe, expect, it } from 'vitest';
import { readSimFavorites, sameFavorites, type SimDoc } from '../../../src/engine/simulation';
import { createGitHub } from '../../../src/sync/github';
import { createHttp } from '../../../src/sync/http';
import { paths } from '../../../src/sync/pipeline';
import { publishSimulation, simulationCommitMessage } from '../../../src/sync/simulation';
import { FakeDrive, FakeRepo, fakeTransport } from './fakeServer';

const TOKEN = 'github_pat_SIMULATION_SECRET_123';

function setup() {
  const repo = new FakeRepo();
  repo.files.set(paths.index, '{"schemaVersion":1}');
  const { transport, log } = fakeTransport(new FakeDrive(), repo);
  const http = createHttp({ transport, sleep: async () => {}, secrets: () => [TOKEN] });
  const github = createGitHub(http, { owner: 'o', repo: 'r', branch: 'main', token: TOKEN });
  return { repo, github, log };
}

const fav = (name: string) => ({
  name,
  savedAt: '2026-10-30T03:00:00.000Z',
  state: { rotation: 1 },
});

describe('publishSimulation', () => {
  it('목록 전체를 simulation.json 하나로 커밋하고, 데이터 파일은 건드리지 않는다', async () => {
    const { repo, github } = setup();
    const now = new Date('2026-10-30T04:05:00.000Z');
    const res = await publishSimulation(github, [fav('P1 리시브'), fav('P6 수비')], now);
    expect(res.attempts).toBe(1);
    const doc = JSON.parse(repo.files.get(paths.simulation)!) as SimDoc;
    expect(doc).toEqual({
      schemaVersion: 1,
      updatedAt: now.toISOString(),
      favorites: [fav('P1 리시브'), fav('P6 수비')],
    });
    expect(repo.lastTreeEntries.map((e) => e.path)).toEqual([paths.simulation]);
    expect(repo.files.get(paths.index)).toBe('{"schemaVersion":1}');
    expect(repo.commits.get(repo.ref)!.message).toBe('data: simulation 2026-10-30 13:05 KST (2)');
  });

  it('토큰은 커밋 내용·메시지에 없다', async () => {
    const { repo, github } = setup();
    await publishSimulation(github, [fav('x')]);
    expect(repo.files.get(paths.simulation)).not.toContain(TOKEN);
    expect(repo.commits.get(repo.ref)!.message).not.toContain(TOKEN);
  });

  it('커밋 메시지 형식 (KST)', () => {
    expect(simulationCommitMessage(new Date('2026-10-29T23:30:00.000Z'), 0)).toBe(
      'data: simulation 2026-10-30 08:30 KST (0)',
    );
  });
});

describe('readSimFavorites / sameFavorites', () => {
  it('이름 없는 항목은 버리고, 시각이 없으면 0 시각', () => {
    expect(
      readSimFavorites([{ name: ' A ', state: 1 }, { name: '' }, null, 'x', { savedAt: 'y' }]),
    ).toEqual([{ name: 'A', savedAt: new Date(0).toISOString(), state: 1 }]);
    expect(readSimFavorites({})).toEqual([]);
  });
  it('같은 목록 비교', () => {
    expect(sameFavorites([fav('a')], [fav('a')])).toBe(true);
    expect(sameFavorites([fav('a')], [fav('b')])).toBe(false);
  });
});

describe('GitHub 요청은 브라우저 캐시를 쓰지 않는다', () => {
  it('ref 읽기·커밋 모두 cache: no-store', async () => {
    const { createGitHub } = await import('../../../src/sync/github');
    const { createHttp } = await import('../../../src/sync/http');
    const seen: (RequestCache | undefined)[] = [];
    const http = createHttp({
      transport: async (url, init) => {
        seen.push(init.cache);
        if (url.endsWith('/git/blobs')) return Response.json({ sha: 'b' });
        if (url.includes('/git/ref/')) return Response.json({ object: { sha: 'p' } });
        if (url.includes('/git/commits/p')) return Response.json({ tree: { sha: 't' } });
        if (url.endsWith('/git/trees')) return Response.json({ sha: 't2' });
        if (url.endsWith('/git/commits')) return Response.json({ sha: 'c' });
        return Response.json({});
      },
    });
    const gh = createGitHub(http, { owner: 'o', repo: 'r', branch: 'main', token: 'x' });
    await gh.commit([{ path: 'a.json', content: '{}' }], 'm');
    expect(seen.length).toBeGreaterThan(4);
    expect(seen.every((c) => c === 'no-store')).toBe(true);
  });
});
