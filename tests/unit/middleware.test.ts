import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { onRequest, setJwtConfigForTest } from '../../functions/_middleware';
import { ACCESS_JWT } from '../../src/config/access';

const call = (path: string, email?: string) =>
  onRequest({
    request: new Request(`https://hyundai-volley.pages.dev${path}`, {
      headers: email ? { 'Cf-Access-Authenticated-User-Email': email } : {},
    }),
    next: async () => new Response('ok'),
  });

describe('사이트 앞단 함수 (이메일 헤더 모드)', () => {
  beforeAll(() => setJwtConfigForTest({ teamDomain: '', aud: '' }));
  afterAll(() => setJwtConfigForTest(ACCESS_JWT));

  it('고정 관리자는 /admin·/s 통과, /api/me = admin', async () => {
    expect((await call('/admin', 'jinyoon.park@gmail.com')).status).toBe(200);
    expect((await call('/s', 'chaeboongkim@gmail.com')).status).toBe(200);
    const me = await call('/api/me', 'jinyoon.park@gmail.com');
    expect(await me.json()).toEqual({ role: 'admin' });
  });

  it('로그인 이메일이 없거나 목록에 없으면 403', async () => {
    expect((await call('/')).status).toBe(403);
    expect((await call('/data/index.json', 'stranger@example.com')).status).toBe(403);
    expect((await call('/api/me', 'stranger@example.com')).status).toBe(403);
  });
});

describe('사이트 앞단 함수 (JWT 검증 모드, 실제 설정)', () => {
  it('이메일 헤더만 위조해 보내면 403', async () => {
    expect(ACCESS_JWT.teamDomain).toMatch(/\.cloudflareaccess\.com$/);
    expect((await call('/admin', 'jinyoon.park@gmail.com')).status).toBe(403);
  });

  it('서명이 틀린 토큰도 403', async () => {
    const res = await onRequest({
      request: new Request('https://hyundai-volley.pages.dev/', {
        headers: { 'Cf-Access-Jwt-Assertion': 'eyJhbGciOiJIUzI1NiJ9.e30.xxx' },
      }),
      next: async () => new Response('ok'),
    });
    expect(res.status).toBe(403);
  });
});
