// Cloudflare Access 정책의 이메일 목록 만들기 (docs/02 §6.1). 순수 함수: 앞단 함수와 테스트가 쓴다.
// PIN 은 Access 정책에 들어 있는 이메일에만 실제로 간다. 그래서 권한관리 시트의 이메일을 정책에 넣는다.
// 고정 관리자는 저장소에 해시만 있으므로, 지금 정책에 있는 고정 관리자 이메일을 그대로 남긴다.
import { FIXED_ADMIN_HASHES } from '../config/access';
import { hashEmail, normalizeEmail } from './rules';

/** Access 규칙 하나 (이메일 규칙만 다룬다. 나머지는 그대로 둔다) */
export type AccessRule = { email?: { email: string } } & Record<string, unknown>;

export interface PolicyEmailsResult {
  include: AccessRule[];
  /** 새로 들어간 이메일 수 / 빠진 이메일 수 (고정 관리자 제외) */
  added: number;
  removed: number;
  /** 정책에 남겨 둔 고정 관리자 수 */
  keptAdmins: number;
}

/**
 * 새 include 목록: 지금 정책의 고정 관리자 이메일 + 시트 이메일.
 * 이메일이 아닌 규칙(Everyone 등)은 뺀다: 남기면 목록에 없는 사람에게도 PIN 이 간다.
 */
export async function buildPolicyInclude(
  current: AccessRule[],
  sheetEmails: string[],
  fixedAdmins: readonly string[] = FIXED_ADMIN_HASHES,
): Promise<PolicyEmailsResult> {
  const before = new Set<string>();
  const keep = new Set<string>();
  for (const r of current) {
    const e = r.email?.email;
    if (!e) continue;
    const email = normalizeEmail(e);
    if (fixedAdmins.includes(await hashEmail(email))) keep.add(email);
    else before.add(email);
  }
  const wanted = new Set<string>();
  for (const e of sheetEmails) {
    const email = normalizeEmail(e);
    if (email && !keep.has(email)) wanted.add(email);
  }
  const all = [...keep, ...[...wanted].sort()];
  return {
    include: all.map((email) => ({ email: { email } })),
    added: [...wanted].filter((e) => !before.has(e)).length,
    removed: [...before].filter((e) => !wanted.has(e)).length,
    keptAdmins: keep.size,
  };
}

/** 관리자 화면 → 앞단 함수 요청·응답 */
export interface PolicySyncRequest {
  emails: string[];
}
export type PolicySyncResponse =
  | { ok: true; added: number; removed: number; total: number; keptAdmins: number }
  | {
      ok: false;
      error: 'NOT_CONFIGURED' | 'NO_FIXED_ADMIN' | 'BAD_REQUEST' | 'CLOUDFLARE_API';
      detail?: string;
    };
