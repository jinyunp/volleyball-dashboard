// 화면 단위 권한 확인. 역할을 아직 모르면 아무것도 그리지 않고, 권한이 없으면 안내만 보여 준다.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { PageShell } from '../pages/PageShell';
import type { Role } from './rules';
import { useAccess } from './useAccess';

export function RequireRole({
  allow,
  children,
}: {
  allow: (role: Role | null) => boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const { loading, role } = useAccess();
  if (loading) return null;
  if (!allow(role)) {
    return (
      <PageShell title={t('access.deniedTitle')}>
        <span aria-hidden="true">🔒 </span>
        {t('access.denied')}
      </PageShell>
    );
  }
  return <>{children}</>;
}
