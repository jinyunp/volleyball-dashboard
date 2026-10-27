// T-1 경기요약 visual (선택 경기, 기본은 최근 경기), T-5 경기 목록 (클릭 → 선택, 경기 보기 → 이동)
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Card } from '../../components/Card';
import { MatchSummaryBars } from '../../components/MatchSummaryBars';
import { matchResult } from '../../engine/build';
import { competitionMatchSummary, type CompetitionMatch } from '../../engine/competition';
import { toAppLanguage } from '../../i18n';
import { formatKstDay, roundLabel } from '../../i18n/format';
import type { CompetitionView } from './useCompetitionView';
import styles from './competition.module.css';

export function MatchSummaryCard({
  view,
  match,
}: {
  view: CompetitionView;
  match: CompetitionMatch | undefined;
}) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const summary = match ? competitionMatchSummary(match) : null;
  return (
    <Card
      title={t('card.matchSummary.title')}
      k="card.matchSummary"
      span={6}
      description={
        match
          ? t('comp.matchOf', {
              date: formatKstDay(match.date, lang),
              home: view.teamName(match.home),
              away: view.teamName(match.away),
            })
          : undefined
      }
      actions={
        match && (
          <Link to={`/m/${encodeURIComponent(match.matchId)}`} className={styles.viewLink}>
            {t('matchList.view')}
          </Link>
        )
      }
    >
      {match && summary ? (
        <MatchSummaryBars
          home={{ name: view.teamName(match.home), values: summary.home }}
          away={{ name: view.teamName(match.away), values: summary.away }}
        />
      ) : (
        <p className={styles.empty}>{t('app.noData')}</p>
      )}
    </Card>
  );
}

export function MatchListCard({
  view,
  selected,
  onSelect,
}: {
  view: CompetitionView;
  selected: string | undefined;
  onSelect: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const navigate = useNavigate();
  // 최근 경기가 위로
  const rows = [...view.matches].reverse();
  // 라운드가 있는 대회(파일 이름 1R_ …)만 라운드 열을 보인다
  const hasRounds = view.rounds.length > 0;
  const open = (id: string) => void navigate(`/m/${encodeURIComponent(id)}`);

  return (
    <Card title={t('card.matchList.title')} k="card.matchList" span={6}>
      <div className={styles.scrollY}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>{t('matchList.date')}</th>
              {hasRounds && <th className={styles.center}>{t('matchList.round')}</th>}
              <th className={styles.right}>{t('matchList.home')}</th>
              <th className={styles.center}>{t('matchList.result')}</th>
              <th>{t('matchList.away')}</th>
              <th className={styles.hideMobile}>{t('matchList.sets')}</th>
              <th>
                <span className="sr-only">{t('matchList.view')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const { setsWon, result } = matchResult(m.setScores);
              const isSel = m.matchId === selected;
              return (
                <tr
                  key={m.matchId}
                  className={`${styles.clickRow} ${isSel ? styles.selected : ''}`}
                  aria-current={isSel ? 'true' : undefined}
                  tabIndex={0}
                  onClick={() => onSelect(m.matchId)}
                  onDoubleClick={() => open(m.matchId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(m.matchId);
                    }
                  }}
                  data-testid={`match-row-${m.matchId}`}
                >
                  <td className={styles.num}>{formatKstDay(m.date, lang)}</td>
                  {hasRounds && (
                    <td className={`${styles.center} ${styles.num}`}>
                      {m.round != null ? roundLabel(t, m.round) : '–'}
                    </td>
                  )}
                  <td className={`${styles.right} ${result === 'home' ? styles.bold : ''}`}>
                    {view.teamName(m.home)}
                  </td>
                  <td className={`${styles.center} ${styles.num}`}>
                    {setsWon[0]}:{setsWon[1]}
                    {result === 'incomplete' && (
                      <span className={styles.warnIcon} title={t('matchList.incomplete')}>
                        <span aria-hidden="true"> ⚠</span>
                        <span className="sr-only">{t('matchList.incomplete')}</span>
                      </span>
                    )}
                  </td>
                  <td className={result === 'away' ? styles.bold : undefined}>
                    {view.teamName(m.away)}
                  </td>
                  <td className={`${styles.hideMobile} ${styles.setScores}`}>
                    {m.setScores.map((s) => `${s[0]}-${s[1]}`).join(' ')}
                  </td>
                  <td>
                    <Link
                      to={`/m/${encodeURIComponent(m.matchId)}`}
                      className={styles.rowLink}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`${t('matchList.view')} ${view.teamName(m.home)} – ${view.teamName(m.away)}`}
                    >
                      →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
