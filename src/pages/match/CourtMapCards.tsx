// M-7 서브 맵 (서버 선택), M-8 공격 방향 맵 (선수·콤비 선택). Court 컴포넌트, 효과 색 + 모양 범례.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { Court } from '../../components/Court';
import { attackArrows, playMark, serveArrows } from '../../components/courtMarks';
import { LabeledSelect } from '../../components/Segmented';
import type { Play } from '../../engine/types';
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
function playersOf(view: MatchView, plays: Play[]) {
  const nos = [...new Set(plays.map((p) => p.player))].sort((a, b) => a - b);
  return nos.map((no) => {
    const info = view.doc.rosters[view.side].find((r) => r.shirtNumber === no);
    return { value: String(no), label: `#${no} ${info?.name ?? ''}`.trim() };
  });
}

const zoneText = (z: number | null, sz: string | null) => `${z ?? '?'}${sz ?? ''}`;

export function ServeMapCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  const { side } = view;
  const [server, setServer] = useState(ALL);
  const serves = useMemo(
    () => view.rallies.flatMap((r) => r.plays.filter((p) => p.skill === 'S' && p.team === side)),
    [view.rallies, side],
  );
  const options = playersOf(view, serves);
  const value = options.some((o) => o.value === server) ? server : ALL;

  const describe = (p: Play) =>
    [
      `#${p.player}`,
      `${zoneText(p.startZone, null)} → ${zoneText(p.endZone, p.endSubZone)}`,
      t(MARK_LABEL[playMark(p)]),
      t(`effect.${p.effect}`),
    ].join(' · ');
  const arrows = serveArrows(view.rallies, side, {
    server: value ? Number(value) : undefined,
    describe,
  });

  return (
    <Card
      title={t('card.serveMap.title')}
      k="card.serveMap"
      span={4}
      description={view.teamName(side)}
      filtered={view.filtered}
      phaseNotApplied={!!view.filters.phase}
      actions={
        <LabeledSelect
          label={t('match.server')}
          value={value}
          onChange={setServer}
          options={[{ value: ALL, label: t('filter.all') }, ...options]}
        />
      }
    >
      <Court label={`${t('card.serveMap.title')} · ${view.teamName(side)}`} arrows={arrows} />
    </Card>
  );
}

export function AttackMapCard({ view }: { view: MatchView }) {
  const { t } = useTranslation();
  const { side, doc } = view;
  const [player, setPlayer] = useState(ALL);
  const [combo, setCombo] = useState(ALL);
  const attacks = useMemo(
    () =>
      view.attackRallies.flatMap((r) => r.plays.filter((p) => p.skill === 'A' && p.team === side)),
    [view.attackRallies, side],
  );
  const players = playersOf(view, attacks);
  const combos = [...new Set(attacks.map((p) => p.combination).filter((c): c is string => !!c))]
    .sort()
    .map((c) => {
      const d = doc.dictionaries.attackCombinations.find((x) => x.code === c);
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
  const arrows = attackArrows(view.attackRallies, side, {
    player: pv ? Number(pv) : undefined,
    combination: cv || undefined,
    describe,
  });

  return (
    <Card
      title={t('card.attackMap.title')}
      k="card.attackMap"
      span={4}
      description={view.teamName(side)}
      filtered={view.filtered}
      actions={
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
      }
    >
      <Court label={`${t('card.attackMap.title')} · ${view.teamName(side)}`} arrows={arrows} />
    </Card>
  );
}
