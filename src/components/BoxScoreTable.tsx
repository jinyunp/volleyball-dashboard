// 박스스코어 표 (docs/01 M-4, M-9: DataVolley 리포트 형식). 팀·선수 공용.
// 서브(시도·에이스·범실·효율) 리시브(시도·완벽%·정확%·효율) 공격(시도·득점·범실·차단·성공률·효율)
// 블로킹(득점·유효) 디그(시도·성공%). 모든 지표 열에 InfoTip, 표본 부족은 StatValue 가 흐리게.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { SkillBox } from '../engine/types';
import { InfoTip } from './InfoTip';
import { StatValue } from './StatValue';
import styles from './BoxScoreTable.module.css';

interface Col {
  group: 'S' | 'R' | 'A' | 'B' | 'D';
  label: string;
  help: string;
  get: (b: SkillBox) => number | null;
  /** 비율 열: 분모(시도 수) */
  n?: (b: SkillBox) => number;
}

const COLS: Col[] = [
  { group: 'S', label: 'box.n', help: 'serve.n', get: (b) => b.serve.n },
  { group: 'S', label: 'box.ace', help: 'serve.ace', get: (b) => b.serve.ace },
  { group: 'S', label: 'box.err', help: 'serve.err', get: (b) => b.serve.err },
  { group: 'S', label: 'box.eff', help: 'serve.eff', get: (b) => b.serve.eff, n: (b) => b.serve.n },
  { group: 'R', label: 'box.n', help: 'reception.n', get: (b) => b.reception.n },
  {
    group: 'R',
    label: 'box.perfectPct',
    help: 'reception.perfectPct',
    get: (b) => b.reception.perfectPct,
    n: (b) => b.reception.n,
  },
  {
    group: 'R',
    label: 'box.positivePct',
    help: 'reception.positivePct',
    get: (b) => b.reception.positivePct,
    n: (b) => b.reception.n,
  },
  {
    group: 'R',
    label: 'box.eff',
    help: 'reception.eff',
    get: (b) => b.reception.eff,
    n: (b) => b.reception.n,
  },
  { group: 'A', label: 'box.n', help: 'attack.n', get: (b) => b.attack.n },
  { group: 'A', label: 'box.kill', help: 'attack.kill', get: (b) => b.attack.kill },
  { group: 'A', label: 'box.err', help: 'attack.err', get: (b) => b.attack.err },
  { group: 'A', label: 'box.blocked', help: 'attack.blocked', get: (b) => b.attack.blocked },
  {
    group: 'A',
    label: 'box.killPct',
    help: 'attack.killPct',
    get: (b) => b.attack.killPct,
    n: (b) => b.attack.n,
  },
  {
    group: 'A',
    label: 'box.eff',
    help: 'attack.eff',
    get: (b) => b.attack.eff,
    n: (b) => b.attack.n,
  },
  { group: 'B', label: 'box.point', help: 'block.point', get: (b) => b.block.point },
  { group: 'B', label: 'box.positive', help: 'block.positive', get: (b) => b.block.positive },
  { group: 'D', label: 'box.n', help: 'dig.n', get: (b) => b.dig.n },
  {
    group: 'D',
    label: 'box.successPct',
    help: 'dig.successPct',
    get: (b) => b.dig.successPct,
    n: (b) => b.dig.n,
  },
];
const GROUPS = ['S', 'R', 'A', 'B', 'D'] as const;

export interface BoxRow {
  key: string;
  label: ReactNode;
  box: SkillBox;
}

export function BoxScoreTable({
  rows,
  firstCol,
  showPoints = false,
}: {
  rows: BoxRow[];
  /** 첫 열 머리글 (팀 / 선수) */
  firstCol: string;
  /** 득점 열 (선수 박스스코어) */
  showPoints?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={styles.scroll}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th rowSpan={2} className={styles.name}>
              {firstCol}
            </th>
            {showPoints && (
              <th rowSpan={2} className={styles.num}>
                <span className={styles.th}>
                  {t('metric.points')}
                  <InfoTip k="points" />
                </span>
              </th>
            )}
            {GROUPS.map((g) => (
              <th
                key={g}
                colSpan={COLS.filter((c) => c.group === g).length}
                className={styles.group}
              >
                {t(`skill.${g}`)}
              </th>
            ))}
          </tr>
          <tr>
            {COLS.map((c, i) => (
              <th
                key={i}
                className={`${styles.num} ${COLS[i - 1]?.group !== c.group ? styles.start : ''}`}
              >
                <span className={styles.th}>
                  {t(c.label)}
                  <InfoTip k={c.help} />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row" className={styles.name}>
                {r.label}
              </th>
              {showPoints && (
                <td className={styles.num}>
                  <strong>{r.box.points}</strong>
                </td>
              )}
              {COLS.map((c, i) => (
                <td
                  key={i}
                  className={`${styles.num} ${COLS[i - 1]?.group !== c.group ? styles.start : ''}`}
                >
                  <StatValue value={c.get(r.box)} pct={!!c.n} n={c.n?.(r.box)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
