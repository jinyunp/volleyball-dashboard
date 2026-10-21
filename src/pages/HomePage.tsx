import { Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { SchemaMismatchError } from '../data/fetchJson';
import { pickDefaultCompetition, useIndex } from '../data/queries';
import { PageShell } from './PageShell';

// `/`: 최근 대회로 이동. 대회가 없으면 안내 문구 (docs/06 §2)
export default function HomePage() {
  const { t } = useTranslation();
  const index = useIndex();
  if (index.isPending) return null;

  const target = index.data ? pickDefaultCompetition(index.data) : null;
  if (target) return <Navigate to={`/c/${encodeURIComponent(target)}`} replace />;

  const message =
    index.error instanceof SchemaMismatchError ? t('app.schemaMismatch') : t('app.noData');
  return <PageShell title={t('app.title')}>{message}</PageShell>;
}
