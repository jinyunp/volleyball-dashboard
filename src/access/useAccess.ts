// 로그인한 사람의 역할 (사이트 앞단 함수의 /api/me). 메뉴·화면을 고르는 데만 쓴다.
// 실제 차단은 서버(functions/_middleware.ts)가 한다. 개발 서버에는 앞단 함수가 없으므로 관리자로 본다.
import { useQuery } from '@tanstack/react-query';
import type { Role } from './rules';

export interface AccessState {
  /** 아직 모름 */
  loading: boolean;
  /** null: 확인 실패·미등록 (가장 좁게: 시뮬레이션·관리자 숨김) */
  role: Role | null;
}

async function fetchRole(): Promise<Role | null> {
  if (import.meta.env.DEV) return 'admin';
  try {
    const res = await fetch('/api/me', { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return null;
    const body = (await res.json()) as { role?: Role | null };
    return body.role ?? null;
  } catch {
    return null;
  }
}

export function useAccess(): AccessState {
  const q = useQuery({ queryKey: ['access', 'me'], queryFn: fetchRole, staleTime: 5 * 60_000 });
  return { loading: q.isPending, role: q.data ?? null };
}
