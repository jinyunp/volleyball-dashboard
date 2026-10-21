// 경고 배너 (docs/06 §7): 코드 + 값 → i18n warn.* 문구. 노랑 + ⚠ 아이콘 (색만으로 전달하지 않음)
import { useTranslation } from 'react-i18next';
import type { DataWarning, WarningCode } from '../engine/types';
import { warningValues } from './format';
import styles from './WarningBanner.module.css';

export type BannerCode = WarningCode | 'standingsIncomplete';

type Props =
  | { warning: DataWarning; code?: never; values?: never }
  | { code: BannerCode; values?: Record<string, unknown>; warning?: never };

export function WarningBanner(props: Props) {
  const { t } = useTranslation();
  const code = props.warning ? props.warning.code : props.code;
  const values = props.warning ? warningValues(props.warning) : (props.values ?? {});
  return (
    <div className={styles.banner} role="status" data-code={code}>
      <span className={styles.icon} aria-hidden="true">
        ⚠
      </span>
      <p className={styles.text}>{t(`warn.${code}`, values)}</p>
    </div>
  );
}
