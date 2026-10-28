// 경기 화면 왼쪽 세로 탭: 대회 → 라운드 → 경기 (라운드가 없는 대회는 대회 → 경기)
//   보고 있는 경기의 대회·라운드는 펼쳐 두고, 나머지는 눌러서 펼친다.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { compareRounds } from '../../engine/filters';
import type { DataIndex, MatchMeta, Round } from '../../engine/types';
import { toAppLanguage } from '../../i18n';
import { formatKstDay, roundLabel } from '../../i18n/format';
import { useTeamDisplayName } from '../../i18n/teamName';
import styles from './matchNav.module.css';

interface RoundGroup {
  /** 펼침 상태 키 */
  key: string;
  round: Round | null;
  matches: MatchMeta[];
}

interface CompetitionGroup {
  id: string;
  name: string;
  /** 라운드가 하나도 없으면 null (경기를 바로 나열) */
  rounds: RoundGroup[] | null;
  matches: MatchMeta[];
}

/** 세로 탭은 긴 이름 (1라운드, 준플레이오프 …) */
const LONG = 'long';

const byDate = (a: MatchMeta, b: MatchMeta) => a.date.localeCompare(b.date);

function groupMatches(index: DataIndex, lang: 'ko' | 'en'): CompetitionGroup[] {
  return index.competitions.map((c) => {
    const matches = index.matches.filter((m) => m.competitionId === c.id).sort(byDate);
    const hasRounds = matches.some((m) => m.round != null);
    let rounds: RoundGroup[] | null = null;
    if (hasRounds) {
      const map = new Map<Round | null, MatchMeta[]>();
      for (const m of matches) {
        const r = m.round ?? null;
        map.set(r, [...(map.get(r) ?? []), m]);
      }
      // 정규 라운드 → 준플레이오프 → 플레이오프 → 챔프전, 라운드 없는 경기는 맨 아래
      rounds = [...map.entries()]
        .sort(([a], [b]) => (a == null ? 1 : b == null ? -1 : compareRounds(a, b)))
        .map(([round, ms]) => ({ key: `${c.id}|${round ?? '-'}`, round, matches: ms }));
    }
    return { id: c.id, name: lang === 'en' && c.nameEn ? c.nameEn : c.name, rounds, matches };
  });
}

export function MatchNav({ index, current }: { index: DataIndex; current: MatchMeta }) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const { search } = useLocation();
  const display = useTeamDisplayName();
  const groups = groupMatches(index, lang);
  // 직접 펼치거나 접은 항목만 기억. 나머지는 보고 있는 경기의 대회·라운드만 펼친다
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  // 모바일: 목록 전체를 접어 둔다
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentRoundKey = `${current.competitionId}|${current.round ?? '-'}`;
  const isOpen = (key: string, isCurrent: boolean) => toggled[key] ?? isCurrent;
  const toggle = (key: string, isCurrent: boolean) =>
    setToggled((prev) => ({ ...prev, [key]: !isOpen(key, isCurrent) }));

  const matchItem = (m: MatchMeta) => {
    const here = m.id === current.id;
    const incomplete = m.result === 'incomplete';
    return (
      <li key={m.id}>
        <Link
          to={`/m/${encodeURIComponent(m.id)}${search}`}
          className={styles.match}
          aria-current={here ? 'page' : undefined}
          onClick={() => setMobileOpen(false)}
          data-testid={`nav-match-${m.id}`}
        >
          <span className={styles.date}>{formatKstDay(m.date, lang)}</span>
          <span className={styles.teams}>
            <span className={m.result === 'home' ? styles.win : undefined}>
              {display(m.home.name)}
            </span>
            <span className={styles.score}>
              {m.setsWon[0]}:{m.setsWon[1]}
            </span>
            <span className={m.result === 'away' ? styles.win : undefined}>
              {display(m.away.name)}
            </span>
            {incomplete && (
              <span className={styles.warn} title={t('matchList.incomplete')}>
                <span aria-hidden="true">⚠</span>
                <span className="sr-only">{t('matchList.incomplete')}</span>
              </span>
            )}
          </span>
        </Link>
      </li>
    );
  };

  return (
    <nav
      className={styles.nav}
      aria-label={t('matchNav.label')}
      data-open={mobileOpen || undefined}
    >
      <button
        type="button"
        className={styles.mobileToggle}
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((v) => !v)}
      >
        <span aria-hidden="true">{mobileOpen ? '▾' : '▸'}</span>
        {t('matchNav.label')}
      </button>
      <ul className={styles.tree}>
        {groups.map((c) => {
          const compCurrent = c.id === current.competitionId;
          const compOpen = isOpen(c.id, compCurrent);
          return (
            <li key={c.id} className={styles.comp}>
              <button
                type="button"
                className={styles.compHead}
                aria-expanded={compOpen}
                data-current={compCurrent || undefined}
                onClick={() => toggle(c.id, compCurrent)}
              >
                <span className={styles.caret} aria-hidden="true">
                  {compOpen ? '▾' : '▸'}
                </span>
                <span className={styles.label}>{c.name}</span>
                <span className={styles.count}>{c.matches.length}</span>
              </button>
              {compOpen &&
                (c.rounds ? (
                  <ul className={styles.rounds}>
                    {c.rounds.map((r) => {
                      const roundCurrent = r.key === currentRoundKey;
                      const roundOpen = isOpen(r.key, roundCurrent);
                      const label =
                        r.round == null ? t('matchNav.noRound') : roundLabel(t, r.round, LONG);
                      return (
                        <li key={r.key}>
                          <button
                            type="button"
                            className={styles.roundHead}
                            aria-expanded={roundOpen}
                            data-current={roundCurrent || undefined}
                            onClick={() => toggle(r.key, roundCurrent)}
                          >
                            <span className={styles.caret} aria-hidden="true">
                              {roundOpen ? '▾' : '▸'}
                            </span>
                            <span className={styles.label}>{label}</span>
                            <span className={styles.count}>{r.matches.length}</span>
                          </button>
                          {roundOpen && (
                            <ul className={styles.matches}>{r.matches.map(matchItem)}</ul>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <ul className={styles.matches}>{c.matches.map(matchItem)}</ul>
                ))}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
