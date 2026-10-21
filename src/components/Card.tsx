// 카드 (docs/06 §1): 제목 + ⓘ + 한 줄 설명 + 본문. 모든 카드에 InfoTip (CLAUDE.md 4)
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { InfoTip } from './InfoTip';
import styles from './Card.module.css';

export interface CardProps {
  title: string;
  /** 툴팁 키 (help.<k>.*), 예: "card.rotation" */
  k: string;
  description?: string;
  /** 12열 그리드에서 차지할 칸 수 (기본 12). 모바일에서는 항상 전체 */
  span?: 4 | 6 | 8 | 12;
  /** 랠리 필터가 켜졌을 때 "필터 적용됨" 칩 */
  filtered?: boolean;
  /** 페이즈 필터가 켜졌지만 이 카드에는 적용되지 않을 때 */
  phaseNotApplied?: boolean;
  /** 제목 줄 오른쪽 (탭·선택 상자 등) */
  actions?: ReactNode;
  children?: ReactNode;
}

export function Card({
  title,
  k,
  description,
  span = 12,
  filtered,
  phaseNotApplied,
  actions,
  children,
}: CardProps) {
  const { t } = useTranslation();
  const titleId = useId();
  return (
    <section className={styles.card} data-span={span} aria-labelledby={titleId}>
      <header className={styles.head}>
        <h3 id={titleId} className={styles.title}>
          {title}
        </h3>
        <InfoTip k={k} />
        {filtered && <span className={styles.chip}>{t('app.filterApplied')}</span>}
        {phaseNotApplied && (
          <span className={`${styles.chip} ${styles.muted}`}>{t('app.phaseNotApplied')}</span>
        )}
        {actions && <div className={styles.actions}>{actions}</div>}
      </header>
      {description && <p className={styles.desc}>{description}</p>}
      <div className={styles.body}>{children}</div>
    </section>
  );
}

/** 카드 12열 그리드 (카드 간격 16px) */
export function Grid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}
