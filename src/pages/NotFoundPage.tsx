import { useTranslation } from 'react-i18next';
import { PageShell } from './PageShell';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return <PageShell title={t('page.notFound')} />;
}
