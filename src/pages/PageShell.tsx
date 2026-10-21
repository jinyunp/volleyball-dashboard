import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './PageShell.module.css';

/** M0 빈 페이지 공통 틀. 각 화면 구현 시 교체한다. */
export function PageShell({ title, children }: { title: string; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <section>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.note}>{children ?? t('page.empty')}</p>
    </section>
  );
}
