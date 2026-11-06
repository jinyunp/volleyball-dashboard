import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { displayPlayerName, displayTeamName, parsePlayerWorkbook } from '../../src/names/roster';
import { readXlsx } from '../../src/sync/xlsx';

const fixture = () => {
  const b = readFileSync('tests/fixtures/player-sheet.xlsx');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

describe('선수정보 시트', () => {
  it('xlsx 탭·칸 읽기', async () => {
    const sheets = await readXlsx(fixture());
    expect(sheets.map((s) => s.name)).toEqual(['팀목록', '현대캐피탈', '톈진']);
    expect(sheets[1]!.rows[2]!.slice(0, 4)).toEqual([
      '현대캐피탈',
      '3',
      'HSB-92',
      '황승빈 & "세터"',
    ]);
  });

  it('등록코드로 이름표, 경고', async () => {
    const { doc, warnings, playerCount } = parsePlayerWorkbook(await readXlsx(fixture()));
    expect(playerCount).toBe(3);
    expect(doc.players['HSB-98']).toEqual({
      ko: '허수봉',
      en: 'Heo Soobong',
      team: 'HYUNDAI',
      number: 7,
    });
    expect(doc.players['TJ-01']).toEqual({ en: 'Wang Wei', team: 'TIANJIN', number: 1 });
    expect(doc.teams).toEqual({
      HYUNDAI: { ko: '현대캐피탈', en: 'Hyundai Capital' },
      TIANJIN: { ko: '톈진' },
    });
    expect(warnings.map((w) => w.code)).toEqual(['NAMES_NO_CODE', 'NAMES_DUPLICATE']);
  });

  it('화면 이름: 시트 → 추정 표 → 원본', async () => {
    const { doc } = parsePlayerWorkbook(await readXlsx(fixture()));
    const fb = (p: { code: string | null; name: string }) => (p.code === 'X-1' ? '추정' : p.name);
    const heo = { code: 'HSB-98', name: 'Heo Soobong (vsm)' };
    expect(displayPlayerName(doc, heo, 'ko', fb)).toBe('허수봉');
    expect(displayPlayerName(doc, heo, 'en', fb)).toBe('Heo Soobong');
    const tj = { code: 'TJ-01', name: 'WANG W.' };
    expect(displayPlayerName(doc, tj, 'ko', fb)).toBe('WANG W.'); // 한국어이름 빈칸 → 원본
    expect(displayPlayerName(doc, tj, 'en', fb)).toBe('Wang Wei');
    expect(displayPlayerName(null, { code: 'X-1', name: 'x' }, 'ko', fb)).toBe('추정');
    expect(displayTeamName(doc, 'hyundai ', 'en', (n) => n)).toBe('Hyundai Capital');
    expect(displayTeamName(doc, 'TIANJIN', 'en', (n) => n)).toBe('TIANJIN');
    expect(displayTeamName(doc, 'KB', 'ko', () => 'KB손해보험')).toBe('KB손해보험');
  });
});
