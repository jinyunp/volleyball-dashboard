// 테스트용 가짜 Drive·GitHub (메모리). http 래퍼의 Transport 로 끼운다.
import { readFileSync } from 'node:fs';
import type { Transport } from '../../../src/sync/http';

const FIXTURE = readFileSync('tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm', 'utf8');

/** 픽스처 vsm 의 팀·날짜·세트를 바꾼 원문 */
export function vsmText(o: { home: string; away: string; date: string; sets?: number[] }): string {
  const raw = JSON.parse(FIXTURE);
  raw.team.home.code = o.home;
  raw.team.home.name = `Team ${o.home}`;
  raw.team.away.code = o.away;
  raw.team.away.name = `Team ${o.away}`;
  raw.startDate = o.date;
  if (o.sets) raw.scout.sets = o.sets.map((n) => raw.scout.sets[n - 1]);
  return JSON.stringify(raw);
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

interface DriveItem {
  id: string;
  name: string;
  parent: string;
  mimeType: string;
  content?: string;
  md5Checksum?: string;
  modifiedTime: string;
}

export class FakeDrive {
  items = new Map<string, DriveItem>();
  downloads: string[] = [];
  /** 다음 n 번 요청은 401 */
  unauthorized = 0;
  /** 다음 n 번 요청은 403 rateLimitExceeded */
  rateLimited = 0;
  /** 목록 페이지 크기 (페이지네이션 확인용) */
  pageSize = 2;
  private seq = 0;

  folder(id: string, name: string, parent: string) {
    this.items.set(id, {
      id,
      name,
      parent,
      mimeType: 'application/vnd.google-apps.folder',
      modifiedTime: '2026-10-01T00:00:00Z',
    });
  }

  file(id: string, name: string, parent: string, content: string) {
    this.seq++;
    this.items.set(id, {
      id,
      name,
      parent,
      mimeType: name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
      content,
      md5Checksum: `md5-${id}-${this.seq}`,
      modifiedTime: `2026-10-${String(10 + this.seq).padStart(2, '0')}T00:00:00Z`,
    });
  }

  handle(url: URL, init: RequestInit): Response {
    const auth = new Headers(init.headers).get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: { message: 'no auth' } }, 401);
    if (this.unauthorized > 0) {
      this.unauthorized--;
      return json({ error: { errors: [{ reason: 'authError' }] } }, 401);
    }
    if (this.rateLimited > 0) {
      this.rateLimited--;
      return json({ error: { errors: [{ reason: 'rateLimitExceeded' }] } }, 403);
    }
    const m = url.pathname.match(/\/drive\/v3\/files\/(.+)$/);
    if (m && url.searchParams.get('alt') === 'media') {
      const it = this.items.get(decodeURIComponent(m[1]!));
      if (!it?.content) return json({ error: { message: 'not found' } }, 404);
      this.downloads.push(it.name);
      return new Response(it.content, { status: 200 });
    }
    const parent = url.searchParams.get('q')!.match(/^'(.+)' in parents/)![1]!;
    const all = [...this.items.values()].filter((x) => x.parent === parent);
    const start = Number(url.searchParams.get('pageToken') ?? 0);
    const page = all.slice(start, start + this.pageSize);
    const next = start + this.pageSize < all.length ? String(start + this.pageSize) : undefined;
    return json({
      files: page.map(({ id, name, mimeType, md5Checksum, modifiedTime }) => ({
        id,
        name,
        mimeType,
        md5Checksum,
        modifiedTime,
      })),
      ...(next && { nextPageToken: next }),
    });
  }
}

export interface TreeEntry {
  path: string;
  mode: string;
  type: string;
  sha: string | null;
}

export class FakeRepo {
  /** tree sha → 경로별 내용 */
  trees = new Map<string, Map<string, string>>([['t0', new Map()]]);
  commits = new Map<string, { tree: string; message: string; parents: string[] }>([
    ['c0', { tree: 't0', message: 'init', parents: [] }],
  ]);
  blobs = new Map<string, string>();
  ref = 'c0';
  /** 마지막으로 만든 tree 요청 항목 */
  lastTreeEntries: TreeEntry[] = [];
  /** 다음 n 번 PATCH ref 는 422 */
  conflicts = 0;
  /** 다음 blob 요청은 이 상태·메시지로 실패 */
  failBlob: { status: number; message: string } | null = null;
  private n = 0;

  /** 현재 브랜치 파일 */
  get files(): Map<string, string> {
    return this.trees.get(this.commits.get(this.ref)!.tree)!;
  }

  seed(path: string, content: string) {
    this.files.set(path, content);
  }

  handle(url: URL, init: RequestInit): Response {
    const method = (init.method ?? 'GET').toUpperCase();
    const p = url.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    const body = init.body ? JSON.parse(String(init.body)) : null;

    if (method === 'GET' && p.startsWith('/contents/')) {
      const path = decodeURIComponent(p.slice('/contents/'.length));
      const c = this.files.get(path);
      return c === undefined
        ? json({ message: 'Not Found' }, 404)
        : new Response(c, { status: 200 });
    }
    if (method === 'GET' && p.startsWith('/git/ref/heads/'))
      return json({ object: { sha: this.ref } });
    if (method === 'GET' && p.startsWith('/git/commits/')) {
      const sha = p.slice('/git/commits/'.length);
      return json({ sha, tree: { sha: this.commits.get(sha)!.tree } });
    }
    if (method === 'POST' && p === '/git/blobs') {
      if (this.failBlob) {
        const f = this.failBlob;
        this.failBlob = null;
        return json({ message: f.message }, f.status);
      }
      const sha = `b${++this.n}`;
      this.blobs.set(sha, body.content);
      return json({ sha });
    }
    if (method === 'POST' && p === '/git/trees') {
      this.lastTreeEntries = body.tree;
      const next = new Map(this.trees.get(body.base_tree)!);
      for (const e of body.tree as TreeEntry[]) {
        if (e.sha === null) next.delete(e.path);
        else next.set(e.path, this.blobs.get(e.sha)!);
      }
      const sha = `t${++this.n}`;
      this.trees.set(sha, next);
      return json({ sha });
    }
    if (method === 'POST' && p === '/git/commits') {
      const sha = `c${++this.n}`;
      this.commits.set(sha, { tree: body.tree, message: body.message, parents: body.parents });
      return json({ sha, html_url: `https://github.com/o/r/commit/${sha}` });
    }
    if (method === 'PATCH' && p.startsWith('/git/refs/heads/')) {
      if (this.conflicts > 0) {
        this.conflicts--;
        // 그 사이 다른 커밋이 들어온 것처럼 ref 를 옮긴다
        const other = `c${++this.n}`;
        this.commits.set(other, {
          tree: this.commits.get(this.ref)!.tree,
          message: 'other',
          parents: [this.ref],
        });
        this.ref = other;
        return json({ message: 'Update is not a fast forward' }, 422);
      }
      if (this.commits.get(body.sha)!.parents[0] !== this.ref)
        return json({ message: 'not fast forward' }, 422);
      this.ref = body.sha;
      return json({ object: { sha: body.sha } });
    }
    return json({ message: `unhandled ${method} ${p}` }, 500);
  }
}

/** 두 가짜 서버를 묶은 Transport. 모든 요청의 URL·본문·헤더를 기록한다 */
export function fakeTransport(drive: FakeDrive, repo: FakeRepo) {
  const log: { url: string; body: string; auth: string | null }[] = [];
  const transport: Transport = async (url, init) => {
    log.push({
      url,
      body: String(init.body ?? ''),
      auth: new Headers(init.headers).get('Authorization'),
    });
    const u = new URL(url);
    if (u.host === 'www.googleapis.com') return drive.handle(u, init);
    if (u.host === 'api.github.com') return repo.handle(u, init);
    throw new Error(`unexpected host ${u.host}`);
  };
  return { transport, log };
}
