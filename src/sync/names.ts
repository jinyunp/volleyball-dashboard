// 선수 정보 반영 (관리자 전용, docs/04 §8): Drive '선수정보' 시트(모든 탭) → public/data/names.json 커밋 1개.
// 커밋 → Cloudflare 자동 배포(약 1분) → 화면의 선수·팀 이름(KO/EN)이 시트 기준으로 바뀐다.
import {
  parsePlayerWorkbook,
  PLAYER_SHEET_NAME,
  type NamesDoc,
  type NamesWarning,
} from '../names/roster';
import type { Drive } from './drive';
import type { CommitResult, GitHub } from './github';
import { paths } from './pipeline';
import { readXlsx } from './xlsx';

export interface PlayerSheetRead {
  sheetId: string;
  doc: NamesDoc;
  warnings: NamesWarning[];
  playerCount: number;
  teamCount: number;
  /** 한국어이름이 빈 선수 수 (원본 이름으로 보인다) */
  missingKo: number;
}

export class PlayerSheetNotFoundError extends Error {
  override name = 'PlayerSheetNotFoundError';
}

export async function readPlayerSheet(drive: Drive, sheetId: string): Promise<PlayerSheetRead> {
  let id = sheetId.trim();
  if (!id) {
    const found = await drive.findSheetByName(PLAYER_SHEET_NAME);
    if (!found) throw new PlayerSheetNotFoundError(PLAYER_SHEET_NAME);
    id = found.id;
  }
  const sheets = await readXlsx(await drive.exportSheetXlsx(id));
  const { doc, warnings, playerCount } = parsePlayerWorkbook(sheets);
  return {
    sheetId: id,
    doc,
    warnings,
    playerCount,
    teamCount: Object.keys(doc.teams).length,
    missingKo: Object.values(doc.players).filter((p) => !p.ko).length,
  };
}

/** "data: names 2026-11-06 18:05 KST (284)" */
export function namesCommitMessage(now: Date, count: number): string {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return `data: names ${kst.slice(0, 10)} ${kst.slice(11, 16)} KST (${count})`;
}

export function publishNames(
  github: GitHub,
  read: PlayerSheetRead,
  now = new Date(),
): Promise<CommitResult> {
  const doc: NamesDoc = { ...read.doc, updatedAt: now.toISOString() };
  return github.commit(
    [{ path: paths.names, content: JSON.stringify(doc) }],
    namesCommitMessage(now, read.playerCount),
  );
}
