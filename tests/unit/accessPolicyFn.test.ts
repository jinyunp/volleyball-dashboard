import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost } from '../../functions/api/admin/access-policy';

const env = { CF_API_TOKEN: 'tok_secret_123456', CF_ACCOUNT_ID: 'acc', CF_ACCESS_POLICY_ID: 'pol' };
const req = (emails: unknown, origin = 'https://hyundai-volley.pages.dev') =>
  new Request('https://hyundai-volley.pages.dev/api/admin/access-policy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ emails }),
  });

afterEach(() => vi.unstubAllGlobals());

describe('Access 정책 갱신 함수', () => {
  it('정책을 읽고 include 만 바꿔 PUT, 토큰은 응답에 없음', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      if (!init?.method)
        return Response.json({
          result: {
            id: 'pol',
            name: 'Team',
            decision: 'allow',
            include: [{ email: { email: 'chaeboongkim@gmail.com' } }, { everyone: {} }],
            session_duration: '168h',
            created_at: 'x',
          },
        });
      return Response.json({ success: true });
    });
    const res = await onRequestPost({ request: req(['a@example.com']), env });
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain('tok_secret');
    expect(JSON.parse(text)).toMatchObject({ ok: true, total: 2, keptAdmins: 1 });
    expect(calls[1]!.url).toBe(
      'https://api.cloudflare.com/client/v4/accounts/acc/access/policies/pol',
    );
    expect(JSON.parse(calls[1]!.init!.body as string)).toEqual({
      include: [
        { email: { email: 'chaeboongkim@gmail.com' } },
        { email: { email: 'a@example.com' } },
      ],
      name: 'Team',
      decision: 'allow',
      session_duration: '168h',
    });
  });

  it('고정 관리자가 정책에 없으면 바꾸지 않는다', async () => {
    const put = vi.fn();
    vi.stubGlobal('fetch', async (_u: string, init?: RequestInit) => {
      if (init?.method) put();
      return Response.json({
        result: { name: 'Team', decision: 'allow', include: [{ everyone: {} }] },
      });
    });
    const res = await onRequestPost({ request: req(['a@example.com']), env });
    expect(res.status).toBe(409);
    expect(put).not.toHaveBeenCalled();
  });

  it('설정 없음 · 다른 출처 · 잘못된 본문', async () => {
    expect((await onRequestPost({ request: req([]), env: {} })).status).toBe(501);
    expect((await onRequestPost({ request: req([], 'https://evil.example'), env })).status).toBe(
      403,
    );
    expect((await onRequestPost({ request: req('x'), env })).status).toBe(400);
  });
});
