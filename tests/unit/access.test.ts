import { describe, expect, it } from 'vitest';
import {
  canAdmin,
  canSimulate,
  hashEmail,
  makeAccessDoc,
  parseAccessSheet,
  parseCsv,
  pathAllowed,
  roleOf,
  type AccessDoc,
} from '../../src/access/rules';
import { FIXED_ADMIN_HASHES } from '../../src/config/access';
import { parseSheetId } from '../../src/sync/settings';

// 실제 '권한관리' 시트(사용자목록 탭) CSV 내보내기 모양
const CSV = [
  '번호,이름,이메일,등록일자,구분',
  '1,박진윤,JinyunP@naver.com ,2026. 11. 6,코칭스텝',
  '2,선수A,player@example.com,2026. 11. 6,선수',
  '3,외부B,guest@example.com,2026. 11. 6,외부',
  '4,관리C,boss@example.com,2026. 11. 6,관리자',
  '5,,,,',
  '6,오타,not-an-email,,선수',
  '7,중복,player@example.com,,선수',
  '8,"이름, 쉼표",odd@example.com,,감독',
].join('\r\n');

describe('권한관리 시트', () => {
  it('CSV 따옴표·쉼표', () => {
    expect(parseCsv('a,"b,c","d""e"\n1,2,3')).toEqual([
      ['a', 'b,c', 'd"e'],
      ['1', '2', '3'],
    ]);
  });

  it('행 → 역할, 빈 행 건너뜀, 경고', () => {
    const r = parseAccessSheet(CSV);
    expect(r.users.map((u) => [u.email, u.role])).toEqual([
      ['jinyunp@naver.com', 'member'],
      ['player@example.com', 'member'],
      ['guest@example.com', 'external'],
      ['boss@example.com', 'admin'],
      ['odd@example.com', 'external'],
    ]);
    expect(r.users[4]!.name).toBe('이름, 쉼표');
    expect(r.warnings.map((w) => w.code)).toEqual([
      'ACCESS_BAD_EMAIL',
      'ACCESS_DUPLICATE',
      'ACCESS_UNKNOWN_ROLE',
    ]);
  });

  it('머리글이 없으면 경고만', () => {
    expect(parseAccessSheet('a,b\n1,2').warnings[0]!.code).toBe('ACCESS_NO_HEADER');
  });

  it('시트 주소 → ID', () => {
    expect(
      parseSheetId('https://docs.google.com/spreadsheets/d/1gSMOSt-7As__iw87V2M8fCI/edit?usp=x'),
    ).toBe('1gSMOSt-7As__iw87V2M8fCI');
    expect(parseSheetId(' abc ')).toBe('abc');
  });
});

describe('역할 판정', () => {
  it('해시만 저장, 대소문자 무시', async () => {
    const doc = await makeAccessDoc(parseAccessSheet(CSV).users);
    expect(JSON.stringify(doc)).not.toContain('@');
    expect(await roleOf(doc, 'GUEST@example.com')).toBe('external');
    expect(await roleOf(doc, 'jinyunp@naver.com')).toBe('member');
    expect(await roleOf(doc, 'stranger@example.com')).toBeNull();
    expect(await roleOf(doc, null)).toBeNull();
  });

  it('고정 관리자는 시트와 상관없이 관리자, 빈 목록이어도', async () => {
    const empty: AccessDoc = { schemaVersion: 1, updatedAt: null, users: [] };
    expect(FIXED_ADMIN_HASHES).toHaveLength(2);
    expect(FIXED_ADMIN_HASHES).toContain(await hashEmail('jinyoon.park@gmail.com'));
    expect(FIXED_ADMIN_HASHES).toContain(await hashEmail('chaeboongkim@gmail.com'));
    expect(FIXED_ADMIN_HASHES).not.toContain(await hashEmail('jinyunp@naver.com'));
    expect(await roleOf(empty, 'Jinyoon.Park@gmail.com')).toBe('admin');
    expect(await roleOf(empty, 'chaeboongkim@gmail.com')).toBe('admin');
    expect(await roleOf(empty, 'jinyunp@naver.com')).toBeNull();
    const doc: AccessDoc = {
      ...empty,
      users: [{ h: await hashEmail('chaeboongkim@gmail.com'), role: 'external' }],
    };
    expect(await roleOf(doc, 'chaeboongkim@gmail.com')).toBe('admin');
  });

  it('경로 규칙', () => {
    expect(pathAllowed('/c/x', 'external')).toBe(true);
    expect(pathAllowed('/s', 'external')).toBe(false);
    expect(pathAllowed('/s/', 'external')).toBe(false);
    expect(pathAllowed('/data/simulation.json', 'external')).toBe(false);
    expect(pathAllowed('/admin', 'external')).toBe(false);
    expect(pathAllowed('/assets/s.js', 'external')).toBe(true);
    expect(pathAllowed('/s', 'member')).toBe(true);
    expect(pathAllowed('/admin', 'member')).toBe(false);
    expect(pathAllowed('/admin', 'admin')).toBe(true);
    expect(pathAllowed('/access/access.json', 'admin')).toBe(false);
    expect(pathAllowed('/', null)).toBe(false);
    expect(canSimulate('external')).toBe(false);
    expect(canAdmin('member')).toBe(false);
  });
});

describe('Access 정책 이메일', () => {
  it('고정 관리자는 남기고, Everyone 등은 빼고, 시트 이메일로 바꾼다', async () => {
    const { buildPolicyInclude } = await import('../../src/access/policy');
    const r = await buildPolicyInclude(
      [
        { email: { email: 'Jinyoon.Park@gmail.com' } },
        { email: { email: 'old@example.com' } },
        { everyone: {} },
      ],
      ['new@example.com', 'jinyoon.park@gmail.com', 'NEW@example.com'],
    );
    expect(r.include).toEqual([
      { email: { email: 'jinyoon.park@gmail.com' } },
      { email: { email: 'new@example.com' } },
    ]);
    expect([r.added, r.removed, r.keptAdmins]).toEqual([1, 1, 1]);
    expect(pathAllowed('/api/admin/access-policy', 'member')).toBe(false);
    expect(pathAllowed('/api/admin/access-policy', 'admin')).toBe(true);
  });
});
