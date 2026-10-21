// T-2 순위표 (docs/05 §12): 열 정렬, 승패 미확정 경기 안내. 상대팀 필터는 적용하지 않는다 (docs/06 §5)
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../components/Card';
import { InfoTip } from '../../components/InfoTip';
import { WarningBanner } from '../../components/WarningBanner';
import { incompleteCount, standings, type StandingRow } from '../../engine/competition';
import type { CompetitionView } from './useCompetitionView';
import styles from './competition.module.css';

type SortKey = 'rank' | 'played' | 'won' | 'lost' | 'points' | 'setRatio' | 'pointRatio';
interface Col {
  key: SortKey;
  label: string;
  help: string;
}
const col = (key: SortKey): Col => ({ key, label: `standings.${key}`, help: `standings.${key}` });
const RANK = col('rank');
const COLS = (['played', 'won', 'lost', 'points'] as const).map(col);
const SET_RATIO = col('setRatio');
const POINT_RATIO = col('pointRatio');
const ratioText = (v: number | null) => (v === null ? '–' : v.toFixed(3));

export function StandingsCard({ view }: { view: CompetitionView }) {
  const { t } = useTranslation();
  const rows = useMemo(
    () => standings(view.standingsMatches, view.canonical),
    [view.standingsMatches, view.canonical],
  );
  const incomplete = incompleteCount(view.standingsMatches);
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'rank', desc: false });

  const sorted = useMemo(() => {
    const val = (r: StandingRow) => r[sort.key] ?? (sort.desc ? -Infinity : Infinity);
    return [...rows].sort((a, b) => {
      const d = (val(a) as number) - (val(b) as number);
      return (sort.desc ? -d : d) || a.rank - b.rank;
    });
  }, [rows, sort]);

  const header = ({ key, label, help }: Col) => {
    const active = sort.key === key;
    return (
      <th
        key={key}
        className={styles.num}
        aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}
      >
        <span className={styles.th}>
          <button
            type="button"
            className={styles.sortBtn}
            onClick={() =>
              setSort((s) =>
                s.key === key
                  ? { key, desc: !s.desc }
                  : { key, desc: key !== 'rank' && key !== 'lost' },
              )
            }
          >
            {t(label)}
            <span aria-hidden="true">{active ? (sort.desc ? ' ▼' : ' ▲') : ''}</span>
          </button>
          <InfoTip k={help} />
        </span>
      </th>
    );
  };

  return (
    <Card title={t('card.standings.title')} k="card.standings">
      <div className={styles.scrollX}>
        <table className={`${styles.table} ${styles.standings}`}>
          <thead>
            <tr>
              {header(RANK)}
              <th>{t('box.team')}</th>
              {COLS.map((c) => header(c))}
              <th className={styles.num}>
                <span className={styles.th}>
                  {t('standings.sets')}
                  <InfoTip k="standings.sets" />
                </span>
              </th>
              {header(SET_RATIO)}
              <th className={styles.num}>
                <span className={styles.th}>
                  {t('standings.score')}
                  <InfoTip k="standings.score" />
                </span>
              </th>
              {header(POINT_RATIO)}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.code}>
                <td className={styles.num}>{r.rank}</td>
                <td>
                  <Link
                    to={`/t/${encodeURIComponent(r.code)}?c=${encodeURIComponent(view.doc.meta.id)}`}
                    className={styles.teamLink}
                  >
                    {view.teamName(r.code)}
                  </Link>
                </td>
                <td className={styles.num}>{r.played}</td>
                <td className={styles.num}>{r.won}</td>
                <td className={styles.num}>{r.lost}</td>
                <td className={`${styles.num} ${styles.bold}`}>{r.points}</td>
                <td className={styles.num}>
                  {r.setsWon} / {r.setsLost}
                </td>
                <td className={styles.num}>{ratioText(r.setRatio)}</td>
                <td className={styles.num}>
                  {r.pointsFor} / {r.pointsAgainst}
                </td>
                <td className={styles.num}>{ratioText(r.pointRatio)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {incomplete > 0 && (
        <div className={styles.below}>
          <WarningBanner code="standingsIncomplete" values={{ n: incomplete }} />
        </div>
      )}
    </Card>
  );
}
