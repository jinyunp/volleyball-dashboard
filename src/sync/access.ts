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
