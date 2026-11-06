// POST /api/admin/access-policy — 권한관리 시트 이메일을 Cloudflare Access 정책에 넣는다 (docs/02 §6.1).
// 앞단 함수(_middleware.ts)가 먼저 돌아 관리자만 여기까지 온다.
// Cloudflare API 토큰은 Pages 비밀 설정(CF_API_TOKEN)에만 있다. 응답·오류에 토큰을 싣지 않는다.
import {
  buildPolicyInclude,
  type AccessRule,
  type PolicySyncRequest,
  type PolicySyncResponse,
} from '../../../src/access/policy';

interface Env {
  /** 비밀: Access 앱·정책 편집 권한만 있는 API 토큰 */
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  CF_ACCESS_POLICY_ID?: string;
  /** 정책이 애플리케이션 전용(재사용 정책이 아님)일 때만 */
  CF_ACCESS_APP_ID?: string;
}

interface Ctx {
  request: Request;
  env: Env;
}

const json = (body: PolicySyncResponse, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** 정책 편집에 쓰는 필드만 골라 다시 보낸다 (읽기 전용 필드는 PUT 이 거부한다) */
const EDITABLE = [
  'name',
  'decision',
  'exclude',
  'require',
  'session_duration',
  'approval_required',
  'approval_groups',
  'isolation_required',
  'purpose_justification_required',
  'purpose_justification_prompt',
  'precedence',
] as const;

export const onRequestPost = async ({ request, env }: Ctx): Promise<Response> => {
  // 다른 사이트에서 보낸 요청 막기
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return json({ ok: false, error: 'BAD_REQUEST', detail: 'origin' }, 403);
  }
  if (!env.CF_API_TOKEN || !env.CF_ACCOUNT_ID || !env.CF_ACCESS_POLICY_ID) {
    return json({ ok: false, error: 'NOT_CONFIGURED' }, 501);
  }
  let body: PolicySyncRequest;
  try {
    body = (await request.json()) as PolicySyncRequest;
    if (!Array.isArray(body.emails) || body.emails.some((e) => typeof e !== 'string')) throw 0;
  } catch {
    return json({ ok: false, error: 'BAD_REQUEST' }, 400);
  }

  const base = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(env.CF_ACCOUNT_ID)}/access`;
  const url = env.CF_ACCESS_APP_ID
    ? `${base}/apps/${encodeURIComponent(env.CF_ACCESS_APP_ID)}/policies/${encodeURIComponent(env.CF_ACCESS_POLICY_ID)}`
    : `${base}/policies/${encodeURIComponent(env.CF_ACCESS_POLICY_ID)}`;
  const headers = {
    Authorization: `Bearer ${env.CF_API_TOKEN}`,
    'Content-Type': 'application/json',
  };
  const apiError = async (res: Response) => {
    let detail = `${res.status}`;
    try {
      const b = (await res.json()) as { errors?: { message?: string }[] };
      if (b.errors?.[0]?.message) detail += ` ${b.errors[0].message.slice(0, 120)}`;
    } catch {
      /* 본문 없음 */
    }
    return json({ ok: false, error: 'CLOUDFLARE_API', detail }, 502);
  };

  const got = await fetch(url, { headers });
  if (!got.ok) return apiError(got);
  const policy = ((await got.json()) as { result: Record<string, unknown> }).result;
  const current = (policy.include as AccessRule[] | undefined) ?? [];
  const next = await buildPolicyInclude(current, body.emails);
  // 고정 관리자가 정책에 하나도 없으면 바꾸지 않는다 (관리자가 잠기는 것을 막는다)
  if (next.keptAdmins === 0) return json({ ok: false, error: 'NO_FIXED_ADMIN' }, 409);

  const update: Record<string, unknown> = { include: next.include };
  for (const k of EDITABLE) if (policy[k] !== undefined) update[k] = policy[k];
  const put = await fetch(url, { method: 'PUT', headers, body: JSON.stringify(update) });
  if (!put.ok) return apiError(put);
  return json({
    ok: true,
    added: next.added,
    removed: next.removed,
    total: next.include.length,
    keptAdmins: next.keptAdmins,
  });
};
