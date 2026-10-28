// M-7 서브 맵 (서버 선택), M-8 공격 방향 맵 (선수·콤비 선택). 두 팀 코트를 나란히.
// Court 컴포넌트: 자기 코트가 위 (서브·공격이 위 → 아래), 범례 = 결과 선택 (득점·차단당함·범실·연결)
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { Court } from '../../components/Court';
import { attackArrows, playMark, serveArrows } from '../../components/courtMarks';
import { LabeledSelect } from '../../components/Segmented';
import { SIDES } from '../../engine/normalize';
import type { Play, PlayerMeta, Side } from '../../engine/types';
import { usePlayerDisplayName } from '../../i18n/playerName';
import type { MatchView } from './useMatchView';
import styles from './match.module.css';

const ALL = '';
const MARK_LABEL = {
  kill: 'outcome.kill',
  blocked: 'outcome.blocked',
  error: 'outcome.error',
  continue: 'outcome.continue',
} as const;

/** 이 팀의 기술 플레이를 한 선수(등번호) 목록으로 */
function playersOf(
  view: MatchView,
  side: Side,
  plays: Play[],
  playerName: (p: PlayerMeta) => string,
) {
  const nos = [...new Set(plays.map((p) => p.player))].sort((a, b) => a - b);
  return nos.map((no) => {
    const info = view.doc.rosters[side].find((r) => r.shirtNumber === no);
    return { value: String(no), label: `#${no} ${info ? playerName(info) : ''}`.trim() };
  });
}

const zoneText = (z: number | null, sz: string | null) => `${z ?? '?'}${sz ?? ''}`;

function TeamHead({ view, side }: { view: MatchView; side: Side }) {
  return (
    <h4 className={styles.teamHead}>
      <span className={styles.teamDot} data-side={side} aria-hidden="true" />
      {view.teamName(side)}
    </h4>
  );
}

function ServeCourt({ view, side }: { view: MatchView; side: Side }) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const [server, setServer] = useState(ALL);
  const rallies = view.rallies[side];
  const serves = useMemo(
    () => rallies.flatMap((r) => r.plays.filter((p) => p.skill === 'S' && p.team === side)),
    [rallies, side],
  );
  const options = playersOf(view, side, serves, playerName);
  const value = options.some((o) => o.value === server) ? server : ALL;
  const describe = (p: Play) =>
    [
      `#${p.player}`,
      `${zoneText(p.startZone, null)} → ${zoneText(p.endZone, p.endSubZone)}`,
      t(MARK_LABEL[playMark(p)]),
      t(`effect.${p.effect}`),
    ].join(' · ');
  const arrows = serveArrows(rallies, side, {
    server: value ? Number(value) : undefined,
    describe,
  });

  return (
    <div className={styles.teamBlock}>
      <div className={styles.blockHead}>
        <TeamHead view={view} side={side} />
        <LabeledSelect
          label={t('match.server')}
          value={value}
          onChange={setServer}
          options={[{ value: ALL, label: t('filter.all') }, ...options]}
        />
      </div>
      <Court label={`${t('card.serveMap.title')} · ${view.teamName(side)}`} arrows={arrows} />
    </div>
  );
}

function AttackCourt({ view, side }: { view: MatchView; side: Side }) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const [player, setPlayer] = useState(ALL);
  const [combo, setCombo] = useState(ALL);
  const rallies = view.rallies[side];
  const attacks = useMemo(
    () => rallies.flatMap((r) => r.plays.filter((p) => p.skill === 'A' && p.team === side)),
    [rallies, side],
  );
  const players = playersOf(view, side, attacks, playerName);
  const combos = [...new Set(attacks.map((p) => p.combination).filter((c): c is string => !!c))]
    .sort()
    .map((c) => {
      const d = view.doc.dictionaries.attackCombinations.find((x) => x.code === c);
      return { value: c, label: d ? `${c} ${d.name}` : c };
    });
  const pv = players.some((o) => o.value === player) ? player : ALL;
  const cv = combos.some((o) => o.value === combo) ? combo : ALL;
  const describe = (p: Play) =>
    [
      `#${p.player}`,
      p.combination,
      `${zoneText(p.startZone, p.startSubZone)} → ${zoneText(p.endZone, p.endSubZone)}`,
      t(MARK_LABEL[playMark(p)]),
      p.blockers !== null ? t('court.blockers', { n: p.blockers }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
  const arrows = attackArrows(rallies, side, {
    player: pv ? Number(pv) : undefined,
    combination: cv || undefined,
    describe,
  });

  return (
    <div className={styles.teamBlock}>
      <div className={styles.blockHead}>
        <TeamHead view={view} side={side} />
        <div className={styles.selects}>
          <LabeledSelect
            label={t('match.attacker')}
            value={pv}
            onChange={setPlayer}
            options={[{ value: ALL, label: t('filter.all') }, ...players]}
          />
          <LabeledSelect
            label={t('match.combo')}
            value={cv}
            onChange={setCombo}
            options={[{ value: ALL, label: t('filter.all') }, ...combos]}
          />
        </div>
      </div>
      <Court label={`${t('card.attackMap.title')} · ${view.teamName(side)}`} arrows={arrows} />
    </div>
  );
}

export function ServeMapCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  return (
    <Card title={t('card.serveMap.title')} k="card.serveMap" filtered={view.filtered}>
      <div className={styles.pair}>
        {SIDES.map((s) => (
          <ServeCourt key={s} view={view} side={s} />
        ))}
      </div>
    </Card>
  );
}

export function AttackMapCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  return (
    <Card title={t('card.attackMap.title')} k="card.attackMap" filtered={view.filtered}>
      <div className={styles.pair}>
        {SIDES.map((s) => (
          <AttackCourt key={s} view={view} side={s} />
        ))}
      </div>
    </Card>
  );
}
