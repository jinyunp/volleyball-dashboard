// 선수정보 시트 → 화면 이름표 (docs/04 §8). 순수 함수.
// 시트: '팀목록' 탭(원본팀명·한국어팀명·영문팀명) + 팀별 탭(소속팀·등번호·등록코드·한국어이름·영문이름).
// 선수 매칭 키 = 등록코드 (원본 vsm 의 players[].code). 이적해도 코드가 같으므로 팀과 상관없이 맞는다.
// 결과는 public/data/names.json 으로 커밋하고, 화면은 이 표 → src/config 의 추정 표 → 원본 이름 순으로 쓴다.

export const PLAYER_SHEET_NAME = '선수정보';
export const TEAM_TAB = '팀목록';
export const PLAYER_COLUMNS = {
  team: '소속팀',
  number: '등번호',
  code: '등록코드',
  ko: '한국어이름',
  en: '영문이름',
} as const;
export const TEAM_COLUMNS = { raw: '원본팀명', ko: '한국어팀명', en: '영문팀명' } as const;

export interface LocalName {
  ko?: string;
  en?: string;
}

export interface NamesDoc {
  schemaVersion: 1;
  updatedAt: string;
  /** 키 = 원본 팀 이름 (대문자, 공백 정리) */
  teams: Record<string, LocalName>;
  /** 키 = 등록코드 */
  players: Record<string, LocalName & { team?: string; number?: number }>;
}

export type NamesWarning =
  | { code: 'NAMES_NO_TEAM_TAB' }
  | { code: 'NAMES_NO_CODE'; sheet: string; row: number }
  | { code: 'NAMES_DUPLICATE'; sheet: string; row: number; value: string };

export interface NamesSheet {
  name: string;
  rows: string[][];
}

export const teamKey = (name: string): string => name.trim().replace(/\s+/g, ' ').toUpperCase();

const clean = (s: string | undefined): string => (s ?? '').trim();

function table(rows: string[][], must: string): { header: string[]; at: number } | null {
  const at = rows.findIndex((r) => r.some((c) => clean(c) === must));
  return at < 0 ? null : { header: rows[at]!.map(clean), at };
}

export function parsePlayerWorkbook(
  sheets: NamesSheet[],
  now = new Date(),
): { doc: NamesDoc; warnings: NamesWarning[]; playerCount: number } {
  const warnings: NamesWarning[] = [];
  const teams: NamesDoc['teams'] = {};
  /** 한국어팀명·원본팀명 → 팀 키 (팀별 탭의 '소속팀' 값 풀기) */
  const teamOf = new Map<string, string>();

  const teamTab = sheets.find((s) => s.name.trim() === TEAM_TAB);
  if (!teamTab) warnings.push({ code: 'NAMES_NO_TEAM_TAB' });
  else {
    const t = table(teamTab.rows, TEAM_COLUMNS.raw);
    if (t) {
      const iRaw = t.header.indexOf(TEAM_COLUMNS.raw);
      const iKo = t.header.indexOf(TEAM_COLUMNS.ko);
      const iEn = t.header.indexOf(TEAM_COLUMNS.en);
      for (const r of teamTab.rows.slice(t.at + 1)) {
        const raw = clean(r[iRaw]);
        if (!raw) continue;
        const key = teamKey(raw);
        const ko = iKo >= 0 ? clean(r[iKo]) : '';
        const en = iEn >= 0 ? clean(r[iEn]) : '';
        teams[key] = { ...(ko && { ko }), ...(en && { en }) };
        teamOf.set(key, key);
        if (ko) teamOf.set(teamKey(ko), key);
        if (en) teamOf.set(teamKey(en), key);
      }
    }
  }

  const players: NamesDoc['players'] = {};
  let playerCount = 0;
  for (const s of sheets) {
    if (s === teamTab) continue;
    const t = table(s.rows, PLAYER_COLUMNS.code);
    if (!t) continue; // 안내 탭 등은 건너뛴다
    const col = (k: keyof typeof PLAYER_COLUMNS) => t.header.indexOf(PLAYER_COLUMNS[k]);
    const [iTeam, iNum, iCode, iKo, iEn] = [
      col('team'),
      col('number'),
      col('code'),
      col('ko'),
      col('en'),
    ];
    for (let r = t.at + 1; r < s.rows.length; r++) {
      const cells = s.rows[r]!;
      const ko = iKo >= 0 ? clean(cells[iKo]) : '';
      const en = iEn >= 0 ? clean(cells[iEn]) : '';
      const code = clean(cells[iCode]);
      if (!code) {
        if (ko || en) warnings.push({ code: 'NAMES_NO_CODE', sheet: s.name, row: r + 1 });
        continue;
      }
      if (players[code]) {
        warnings.push({ code: 'NAMES_DUPLICATE', sheet: s.name, row: r + 1, value: code });
        continue;
      }
      const teamLabel = iTeam >= 0 ? clean(cells[iTeam]) : '';
      const team = teamOf.get(teamKey(teamLabel || s.name)) ?? teamOf.get(teamKey(s.name));
      const num = iNum >= 0 ? Number(clean(cells[iNum])) : NaN;
      players[code] = {
        ...(ko && { ko }),
        ...(en && { en }),
        ...(team && { team }),
        ...(Number.isFinite(num) && clean(cells[iNum]) !== '' && { number: num }),
      };
      playerCount++;
    }
  }
  return {
    doc: { schemaVersion: 1, updatedAt: now.toISOString(), teams, players },
    warnings,
    playerCount,
  };
}

/** 화면 언어별 선수 이름. 시트 → 추정 표(fallbackKo) → 원본 이름 */
export function displayPlayerName(
  doc: NamesDoc | null | undefined,
  p: { code: string | null; name: string },
  lang: 'ko' | 'en',
  fallbackKo: (p: { code: string | null; name: string }) => string,
): string {
  const row = p.code ? doc?.players[p.code] : undefined;
  if (lang === 'ko') return row?.ko || fallbackKo(p);
  return row?.en || p.name;
}

/** 화면 언어별 팀 이름. 시트 → 추정 표(fallbackKo) → 원본 이름 */
export function displayTeamName(
  doc: NamesDoc | null | undefined,
  name: string,
  lang: 'ko' | 'en',
  fallbackKo: (name: string) => string,
): string {
  const row = doc?.teams[teamKey(name)];
  if (lang === 'ko') return row?.ko || fallbackKo(name);
  return row?.en || name;
}
