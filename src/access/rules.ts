// 접근 권한 규칙 (docs/02 §7). 순수 함수: 브라우저(관리자 화면·앱)와 사이트 앞단 함수가 함께 쓴다.
// 허용 목록 파일(access/access.json)에는 이메일 대신 SHA-256 해시만 넣는다.
import {
  ACCESS_COLUMNS,
  FALLBACK_ROLE,
  FIXED_ADMIN_HASHES,
  ROLE_LABELS,
  type Role,
} from '../config/access';

export type { Role };

export interface AccessUser {
  /** sha256(소문자 이메일) hex */
  h: string;
  role: Role;
}

export interface AccessDoc {
  schemaVersion: 1;
  /** 마지막 반영 시각 (ISO). 아직 반영 전이면 null */
  updatedAt: string | null;
  users: AccessUser[];
}

/** 시트에서 읽은 한 사람 (관리자 화면 미리보기용, 커밋하지 않는다) */
export interface SheetUser {
  row: number;
  name: string;
  email: string;
  label: string;
  role: Role;
}

export type SheetWarning =
  | { code: 'ACCESS_NO_HEADER'; column: string }
  | { code: 'ACCESS_BAD_EMAIL'; row: number; value: string }
  | { code: 'ACCESS_UNKNOWN_ROLE'; row: number; value: string }
  | { code: 'ACCESS_DUPLICATE'; row: number; value: string };

export interface SheetResult {
  users: SheetUser[];
  warnings: SheetWarning[];
}

/** RFC 4180 CSV (따옴표·줄바꿈 포함 칸 지원) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text; // BOM
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const normalizeEmail = (s: string): string => s.trim().toLowerCase();
const normalizeLabel = (s: string): string => s.replace(/\s+/g, '');

export function roleOfLabel(label: string): Role | null {
  return ROLE_LABELS[normalizeLabel(label)] ?? null;
}

/** '권한관리' 시트(사용자목록) CSV → 사람 목록. 이메일이 빈 행은 건너뛴다 */
export function parseAccessSheet(csv: string): SheetResult {
  const rows = parseCsv(csv);
  const warnings: SheetWarning[] = [];
  const headerAt = rows.findIndex((r) => r.some((c) => c.trim() === ACCESS_COLUMNS.email));
  if (headerAt < 0) {
    return { users: [], warnings: [{ code: 'ACCESS_NO_HEADER', column: ACCESS_COLUMNS.email }] };
  }
  const header = rows[headerAt]!.map((c) => c.trim());
  const col = (name: string) => header.indexOf(name);
  const iEmail = col(ACCESS_COLUMNS.email);
  const iName = col(ACCESS_COLUMNS.name);
  const iRole = col(ACCESS_COLUMNS.role);
  if (iRole < 0) warnings.push({ code: 'ACCESS_NO_HEADER', column: ACCESS_COLUMNS.role });

  const users: SheetUser[] = [];
  const seen = new Set<string>();
  for (let r = headerAt + 1; r < rows.length; r++) {
    const cells = rows[r]!;
    const raw = (cells[iEmail] ?? '').trim();
    if (!raw) continue;
    const row = r + 1; // 시트 행 번호 (1부터)
    const email = normalizeEmail(raw);
    if (!EMAIL_RE.test(email)) {
      warnings.push({ code: 'ACCESS_BAD_EMAIL', row, value: raw });
      continue;
    }
    if (seen.has(email)) {
      warnings.push({ code: 'ACCESS_DUPLICATE', row, value: raw });
      continue;
    }
    seen.add(email);
    const label = iRole >= 0 ? (cells[iRole] ?? '').trim() : '';
    let role = roleOfLabel(label);
    if (!role) {
      warnings.push({ code: 'ACCESS_UNKNOWN_ROLE', row, value: label });
      role = FALLBACK_ROLE;
    }
    users.push({ row, name: iName >= 0 ? (cells[iName] ?? '').trim() : '', email, label, role });
  }
  return { users, warnings };
}

/** sha256(소문자 이메일) hex. 브라우저·Workers 둘 다 crypto.subtle 사용 */
export async function hashEmail(email: string): Promise<string> {
  const bytes = new TextEncoder().encode(normalizeEmail(email));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function makeAccessDoc(users: SheetUser[], now = new Date()): Promise<AccessDoc> {
  const out: AccessUser[] = [];
  for (const u of users) out.push({ h: await hashEmail(u.email), role: u.role });
  out.sort((a, b) => a.h.localeCompare(b.h));
  return { schemaVersion: 1, updatedAt: now.toISOString(), users: out };
}

/**
 * 로그인 이메일의 역할. 고정 관리자 → 'admin', 그 외 목록에 없으면 null (차단).
 */
export async function roleOf(
  doc: AccessDoc,
  email: string | null,
  fixedAdmins: readonly string[] = FIXED_ADMIN_HASHES,
): Promise<Role | null> {
  if (!email) return null;
  const h = await hashEmail(email);
  if (fixedAdmins.includes(h)) return 'admin';
  return doc.users.find((u) => u.h === h)?.role ?? null;
}

export const canSimulate = (role: Role | null): boolean => role === 'admin' || role === 'member';
export const canAdmin = (role: Role | null): boolean => role === 'admin';

/** 경로가 시뮬레이션·관리자 전용인지 (앞단 함수가 서버에서 막는다) */
export function pathAllowed(pathname: string, role: Role | null): boolean {
  if (!role) return false;
  const p = pathname.replace(/\/+$/, '') || '/';
  const under = (base: string) => p === base || p.startsWith(`${base}/`);
  if ((under('/admin') || under('/api/admin')) && !canAdmin(role)) return false;
  if ((under('/s') || p === '/data/simulation.json') && !canSimulate(role)) return false;
  // 권한 목록 파일 자체는 누구에게도 보내지 않는다 (정적 파일에 없지만 혹시 몰라)
  if (under('/access')) return false;
  return true;
}

/** "data: access 2026-11-06 15:20 KST (12)" */
export function accessCommitMessage(now: Date, count: number): string {
  const kst = new Date(now.getTime() + 9 * 3600_000).toISOString();
  return `data: access ${kst.slice(0, 10)} ${kst.slice(11, 16)} KST (${count})`;
}

export const ACCESS_PATH = 'access/access.json';
