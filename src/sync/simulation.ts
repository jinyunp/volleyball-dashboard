// 전술 시뮬레이션 즐겨찾기 반영 (관리자 전용): public/data/simulation.json 을 커밋 1개로 올린다.
// 관리자 = 권한관리 시트·고정 관리자로 '관리자' 역할이고, 이 브라우저에 GitHub 토큰과 저장소가 설정된 사람 (docs/02 §6·§7).
// 커밋 → Cloudflare 자동 배포(약 1분) → 다른 사용자 화면은 useSimulationDoc 이 다시 받아 반영.
import { canAdmin, type Role } from '../access/rules';
import { makeSimDoc, type SimFavorite } from '../engine/simulation';
import { createGitHub, type CommitResult, type GitHub } from './github';
import { createHttp } from './http';
import { paths } from './pipeline';
import { hasToken, loadSettings, parseRepo, readToken } from './settings';

/** 이 브라우저가 시뮬레이션을 편집·반영할 수 있는지 */
export function isSimAdmin(role: Role | null): boolean {
  return canAdmin(role) && hasToken() && !!parseRepo(loadSettings().repo);
}

/** 관리자 설정으로 GitHub 클라이언트. 설정이 없으면 null */
export function adminGitHub(): GitHub | null {
  const settings = loadSettings();
  const repo = parseRepo(settings.repo);
  const token = readToken();
  if (!repo || !token) return null;
  const http = createHttp({ secrets: () => [readToken()] });
  return createGitHub(http, { ...repo, branch: settings.branch || 'main', token });
}

/** "data: simulation 2026-10-30 13:05 KST (3)" */
export function simulationCommitMessage(now: Date, count: number): string {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return `data: simulation ${kst.slice(0, 10)} ${kst.slice(11, 16)} KST (${count})`;
}

/** 즐겨찾기 목록 전체를 반영한다 (덮어쓰기) */
export function publishSimulation(
  github: GitHub,
  favorites: SimFavorite[],
  now = new Date(),
): Promise<CommitResult> {
  const doc = makeSimDoc(favorites, now);
  return github.commit(
    [{ path: paths.simulation, content: JSON.stringify(doc) }],
    simulationCommitMessage(now, favorites.length),
  );
}
