// 대표 선발 라인업 (docs/05 §13.1, docs/06 §6.4): 고른 조합을 표준 배치 코트로, 아래에 조합별 % 와 MB 쌍 분배.
// 계산은 engine/lineup.ts 의 lineupCombos 결과만 그린다.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { InfoTip } from '../../components/InfoTip';
import { formatStat } from '../../components/format';
import { lineupKey, type LineupCombo, type LineupSummary } from '../../engine/lineup';
import type { PlayerMeta } from '../../engine/types';
import { usePlayerDisplayName } from '../../i18n/playerName';
import styles from './lineup.module.css';

/** 코트 칸 (코트 아래 팀 기준, 위쪽 = 중앙선): 전위 OP · MB · OH, 후위 OH · MB · S */
const COURT: {
  code: string;
  get: (c: LineupCombo, mb?: LineupCombo['mbs'][number]) => string | undefined;
}[] = [
  { code: 'OP', get: (c) => c.op },
  { code: 'MB', get: (_c, mb) => mb?.mbFront },
  { code: 'OH', get: (c) => c.ohFront },
  { code: 'OH', get: (c) => c.ohBack },
  { code: 'MB', get: (_c, mb) => mb?.mbBack },
  { code: 'S', get: (c) => c.s },
];

const SEP = ' · ';
/** 코트에 표시 중인 조합 표시 (색만으로 전달하지 않게) */
const SELECTED_MARK = '▶';

export function LineupCard({
  summary,
  player,
  description,
  filtered,
  activeKey,
}: {
  summary: LineupSummary;
  player: (id: string) => PlayerMeta | undefined;
  description?: string;
  filtered?: boolean;
  /** 선발 라인업 필터로 고른 조합: 코트에 먼저 보여 준다 (바뀌면 key 로 다시 만든다) */
  activeKey?: string | null;
}) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const [picked, setPicked] = useState(() =>
    Math.max(
      0,
      summary.combos.findIndex((c) => lineupKey(c) === activeKey),
    ),
  );
  // MB 쌍 세부 목록을 펼친 조합 (기본은 모두 접힘)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const combos = summary.combos;
  const sel = combos[picked] ?? combos[0];
  const topMb = sel?.mbs[0];

  const who = (id: string | undefined) => {
    if (!id) return '–';
    const p = player(id);
    // 한국어 화면에서는 국문 이름 (src/config/playerNames.ts, 없으면 원본 이름)
    return p ? `#${p.shirtNumber} ${playerName(p)}` : id.split(':').pop()!;
  };
  const pctText = (v: number | null) => `${formatStat(v, true)}%`;

  return (
    <Card
      title={t('card.lineup.title')}
      k="card.lineup"
      span={12}
      description={description}
      filtered={filtered}
    >
      {!sel ? (
        <p className={styles.empty}>{t('lineup.none')}</p>
      ) : (
        <div className={styles.wrap}>
          <figure className={styles.courtBox} data-testid="lineup-court">
            <div className={styles.net}>{t('lineup.net')}</div>
            <div className={styles.court}>
              {COURT.map((cell, i) => (
                <div key={i} className={styles.cell} data-code={cell.code}>
                  <span className={styles.code}>{cell.code}</span>
                  <span className={styles.name}>{who(cell.get(sel, topMb))}</span>
                </div>
              ))}
            </div>
            <figcaption className={styles.caption}>
              <strong>{pctText(sel.pct)}</strong>{' '}
              {t('lineup.setsOf', { n: sel.sets, total: summary.totalSets })}
              {topMb && sel.mbs.length > 1 && (
                <>
                  {SEP}
                  {t('lineup.mbShown', { pct: pctText(topMb.pct) })}
                </>
              )}
            </figcaption>
          </figure>

          <div className={styles.listBox}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t('lineup.combo')}</th>
                  <th className={styles.num}>
                    <span className={styles.th}>
                      {t('lineup.share')}
                      <InfoTip k="lineup.share" />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {combos.map((c, i) => {
                  const key = lineupKey(c);
                  return (
                    <ComboRows
                      key={key}
                      combo={c}
                      rank={i + 1}
                      selected={c === sel}
                      onSelect={() => setPicked(i)}
                      open={expanded.has(key)}
                      onToggle={() =>
                        setExpanded((prev) => {
                          const next = new Set(prev);
                          if (!next.delete(key)) next.add(key);
                          return next;
                        })
                      }
                      who={who}
                      pctText={pctText}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}

function ComboRows({
  combo,
  rank,
  selected,
  onSelect,
  open,
  onToggle,
  who,
  pctText,
}: {
  combo: LineupCombo;
  rank: number;
  selected: boolean;
  onSelect: () => void;
  open: boolean;
  onToggle: () => void;
  who: (id: string | undefined) => string;
  pctText: (v: number | null) => string;
}) {
  const { t } = useTranslation();
  const names = [
    ['S', combo.s],
    ['OP', combo.op],
    ['OH', combo.ohFront],
    ['OH', combo.ohBack],
  ] as const;
  return (
    <>
      <tr className={styles.comboRow} data-selected={selected || undefined}>
        <td>
          <button
            type="button"
            className={styles.pick}
            aria-pressed={selected}
            onClick={onSelect}
            aria-label={t('lineup.pickAria', { n: rank })}
          >
            <span className={styles.rank}>{selected ? SELECTED_MARK : rank}</span>
            <span className={styles.members}>
              {names.map(([code, id], j) => (
                <span key={j} className={styles.member}>
                  <span className={styles.codeSm}>{code}</span>
                  {who(id)}
                </span>
              ))}
              {combo.bySlotSets > 0 && (
                <span className={styles.note}>{t('lineup.bySlot', { n: combo.bySlotSets })}</span>
              )}
            </span>
          </button>
          {combo.mbs.length > 0 && (
            <button type="button" className={styles.toggle} aria-expanded={open} onClick={onToggle}>
              <span aria-hidden="true">{open ? '▾' : '▸'}</span>
              {t(open ? 'lineup.mbHide' : 'lineup.mbShow', { n: combo.mbs.length })}
            </button>
          )}
        </td>
        <td className={styles.num}>
          <strong>{pctText(combo.pct)}</strong>
          <span className={styles.sets}>{t('lineup.setsN', { n: combo.sets })}</span>
        </td>
      </tr>
      {open &&
        combo.mbs.map((mb) => (
          <tr key={`${mb.mbFront}|${mb.mbBack}`} className={styles.mbRow}>
            <td>
              <span className={styles.members}>
                <span className={styles.member}>
                  <span className={styles.codeSm}>MB</span>
                  {who(mb.mbFront)}
                </span>
                <span className={styles.member}>
                  <span className={styles.codeSm}>MB</span>
                  {who(mb.mbBack)}
                </span>
              </span>
            </td>
            <td className={styles.num}>
              {pctText(mb.pct)}
              <span className={styles.sets}>{t('lineup.setsN', { n: mb.sets })}</span>
            </td>
          </tr>
        ))}
    </>
  );
}
