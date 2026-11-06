// 접근 권한 반영 (관리자 전용, docs/02 §7): Drive '권한관리' 시트 → access/access.json 커밋 1개.
// 커밋 → Cloudflare 자동 배포(약 1분) → 앞단 함수가 새 목록으로 막는다. 이메일은 해시로만 커밋한다.
import { ACCESS_SHEET_NAME } from '../config/access';
import {
  ACCESS_PATH,
  accessCommitMessage,
  makeAccessDoc,
  parseAccessSheet,
  type SheetResult,
  type SheetUser,
} from '../access/rules';
import type { PolicySyncResponse } from '../access/policy';
import type { Drive } from './drive';
import type { CommitResult, GitHub } from './github';

export interface AccessSheetRead extends SheetResult {
  sheetId: string;
}

export class AccessSheetNotFoundError extends Error {
  override name = 'AccessSheetNotFoundError';
}

/** 설정의 시트 ID, 없으면 이름('권한관리')으로 찾아 읽는다 */
export async function readAccessSheet(drive: Drive, sheetId: string): Promise<AccessSheetRead> {
  let id = sheetId.trim();
  if (!id) {
    const found = await drive.findSheetByName(ACCESS_SHEET_NAME);
    if (!found) throw new AccessSheetNotFoundError(ACCESS_SHEET_NAME);
    id = found.id;
  }
  const csv = await drive.exportSheetCsv(id);
  return { sheetId: id, ...parseAccessSheet(csv) };
}

export async function publishAccess(
  github: GitHub,
  users: SheetUser[],
  now = new Date(),
): Promise<CommitResult> {
  const doc = await makeAccessDoc(users, now);
  return github.commit(
    [{ path: ACCESS_PATH, content: `${JSON.stringify(doc, null, 1)}\n` }],
    accessCommitMessage(now, users.length),
  );
}

/**
 * 시트 이메일을 Cloudflare Access 정책에 넣는다 (PIN 을 받을 수 있는 사람, docs/02 §6.1).
 * 사이트 앞단 함수가 Cloudflare API 를 부른다. 개발 서버에는 함수가 없어 NOT_CONFIGURED.
 */
export async function syncAccessPolicy(users: SheetUser[]): Promise<PolicySyncResponse> {
  try {
    const res = await fetch('/api/admin/access-policy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ emails: users.map((u) => u.email) }),
    });
    const type = res.headers.get('Content-Type') ?? '';
    if (!type.includes('application/json')) return { ok: false, error: 'NOT_CONFIGURED' };
    return (await res.json()) as PolicySyncResponse;
  } catch {
    return { ok: false, error: 'NOT_CONFIGURED' };
  }
}
