// 전술 시뮬레이션 /s (docs/06 §6.7): 플레이별 선수의 이상적 위치·대비 상황을 코치하기 위한 화면.
// 왼쪽: 즐겨찾기 · 선택 선수 · 초기 라인업 · 로테이션 · 교체 / 가운데: 상황 탭 · 코트 · 재생 / 오른쪽: 상대 플레이 · 우리 위치 · 우리 플레이
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { Segmented } from '../../components/Segmented';
import { SIM_PHASES, SIM_TEAM_NAME } from '../../config/simulation';
import { useIndex, useSimulationDoc } from '../../data/queries';
import {
  courtLineup,
  defaultSimState,
  readSimFavorites,
  readSimState,
  sameFavorites,
  type SimSpot,
  type SimState,
} from '../../engine/simulation';
import { useAccess } from '../../access/useAccess';
import { adminGitHub, isSimAdmin, publishSimulation } from '../../sync/simulation';
import type { DataIndex, PlayerMeta } from '../../engine/types';
import { usePlayerDisplayName } from '../../i18n/playerName';
import { useTeamDisplayName } from '../../i18n/teamName';
import { PageShell } from '../PageShell';
import { clearDraft, loadDraft, saveDraft, type SimFavorite } from './favorites';
import {
  ChainCard,
  FavoritesCard,
  InfoCard,
  LineupCard,
  MovesCard,
  OppCard,
  PlayerCard,
  RotationCard,
  SubCard,
} from './SimCards';
import { SimContext, type SimCtx, type SimPick } from './simContext';
import { SimCourt } from './SimCourt';
import styles from './simulation.module.css';

const SPEEDS = [0.5, 1, 1.5];

/** 대상 팀 명단: 시즌이 바뀌어 같은 선수(선수 코드)가 둘이면 최근 팀 코드 쪽, 이름 없는 기록 제외 */
function rosterOf(index: DataIndex): { name: string; players: PlayerMeta[] } | null {
  const team = index.teams.find((x) => x.name.trim().toUpperCase() === SIM_TEAM_NAME);
  if (!team) return null;
  const byCode = new Map<string, PlayerMeta>();
  for (const p of team.players) {
    if (!/\p{L}/u.test(p.name)) continue;
    const key = p.code ?? p.id;
    const prev = byCode.get(key);
    if (!prev || p.id.startsWith(`${team.code}:`)) byCode.set(key, p);
  }
  return {
    name: team.name,
    players: [...byCode.values()].sort((a, b) => a.shirtNumber - b.shirtNumber),
  };
}

export default function SimulationPage() {
  const { t } = useTranslation();
  const index = useIndex();
  const roster = useMemo(() => (index.data ? rosterOf(index.data) : null), [index.data]);
  if (!index.data) {
    return (
      <PageShell title={t('sim.title')}>
        {index.error ? t('app.noData') : t('app.loading')}
      </PageShell>
    );
  }
  if (!roster || roster.players.length < 6) {
    return <PageShell title={t('sim.title')}>{t('sim.noTeam', { team: SIM_TEAM_NAME })}</PageShell>;
  }
  return <SimBody teamName={roster.name} players={roster.players} />;
}

function SimBody({ teamName, players }: { teamName: string; players: PlayerMeta[] }) {
  const { t } = useTranslation();
  const playerName = usePlayerDisplayName();
  const teamDisplay = useTeamDisplayName();
  const byId = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const base = useMemo(() => defaultSimState(players), [players]);
  const [s, setS] = useState<SimState>(base);
  const [pick, setPick] = useState<SimPick>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // 관리자 역할 + 토큰·저장소가 설정된 브라우저만 편집. 관리자는 보기 모드로 미리 볼 수 있다
  // (이 화면은 RequireRole 안에서만 그려지므로 역할은 이미 확인된 상태)
  const { role } = useAccess();
  const admin = useMemo(() => isSimAdmin(role), [role]);
  const [editMode, setEditMode] = useState(admin);
  const canEdit = admin && editMode;
  // 반영된 목록 (모든 사용자) + 방금 반영해 아직 배포 전인 목록
  const doc = useSimulationDoc();
  const [justPublished, setJustPublished] = useState<{ list: SimFavorite[]; at: string } | null>(
    null,
  );
  const remote = useMemo(() => readSimFavorites(doc.data?.favorites), [doc.data]);
  const published =
    justPublished && (!doc.data || doc.data.updatedAt < justPublished.at)
      ? justPublished.list
      : remote;
  // 관리자 초안 (반영 전, 이 브라우저)
  const [draft, setDraft] = useState<SimFavorite[] | null>(() => (admin ? loadDraft() : null));
  const favorites = canEdit ? (draft ?? published) : published;
  const dirty = admin && draft !== null && !sameFavorites(draft, published);
  const [pub, setPub] = useState<
    | { state: 'idle' }
    | { state: 'busy' }
    | { state: 'done'; url: string }
    | { state: 'error'; message: string }
  >({ state: 'idle' });
  /** 지금 보고 있는 상황 (이름) */
  const [activeName, setActiveName] = useState<string | null>(null);

  // 재생
  const [anim, setAnim] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeat] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [showAngle, setShowAngle] = useState(false);
  const opts = useRef({ repeat, speed });
  useEffect(() => {
    opts.current = { repeat, speed };
  }, [repeat, speed]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      // 첫 프레임 시각이 시작 시각보다 앞설 수 있다 → 음수 방지
      const dt = Math.max(0, (now - last) / 1000);
      last = now;
      let stop = false;
      setAnim((a) => {
        const next = (a ?? 0) + dt * opts.current.speed;
        if (next < SIM_PHASES) return next;
        if (opts.current.repeat) return 0;
        stop = true;
        return SIM_PHASES;
      });
      if (stop) setPlaying(false);
      else raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const play = useCallback(() => {
    setAnim((a) => (a == null || a >= SIM_PHASES ? 0 : a));
    setPlaying(true);
  }, []);

  // Esc: 코트에서 고르기 취소
  useEffect(() => {
    if (!pick) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPick(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pick]);

  const positionOf = useCallback((id: string) => byId.get(id)?.position, [byId]);
  const court = useMemo(() => courtLineup(s, positionOf), [s, positionOf]);
  const ctx: SimCtx = {
    s,
    canEdit,
    update: (fn) => {
      if (!canEdit) return;
      setS(fn);
      setActiveName(null);
    },
    setRotation: (r) => setS((st) => ({ ...st, rotation: r })),
    players,
    player: (id) => (id ? byId.get(id) : undefined),
    positionOf,
    label: (id) => {
      const p = id ? byId.get(id) : undefined;
      return p ? `#${p.shirtNumber} ${playerName(p)}` : '–';
    },
    court,
    teamName: teamDisplay(teamName),
    pick,
    setPick,
    selected,
    setSelected,
    spotText: (v: SimSpot | null | undefined) =>
      v ? (v.sub === 'M' ? `${v.zone} ${t('sim.center')}` : `${v.zone}${v.sub}`) : '–',
  };

  const setList = (next: SimFavorite[]) => {
    setDraft(next);
    saveDraft(next);
  };
  const saveFav = (name: string) => {
    const what = s.scenario === 'serve' ? t('sim.receive') : t('sim.dig');
    const n = name || t('sim.favDefault', { rot: s.rotation, what });
    const entry: SimFavorite = { name: n, savedAt: new Date().toISOString(), state: s };
    const i = favorites.findIndex((f) => f.name === n);
    setList(i >= 0 ? favorites.map((f, k) => (k === i ? entry : f)) : [entry, ...favorites]);
    setActiveName(n);
  };
  const loadFav = useCallback(
    (list: SimFavorite[], i: number) => {
      const f = list[i];
      if (!f) return;
      setS(readSimState(f.state, base, (id) => byId.has(id)));
      setActiveName(f.name);
      setPick(null);
      setAnim(0);
      setPlaying(true);
    },
    [base, byId],
  );
  const deleteFav = (i: number) => {
    const gone = favorites[i]?.name;
    setList(favorites.filter((_, k) => k !== i));
    if (gone === activeName) setActiveName(null);
  };
  const publish = async () => {
    const github = adminGitHub();
    if (!github || !draft) return;
    setPub({ state: 'busy' });
    try {
      const now = new Date();
      const res = await publishSimulation(github, draft, now);
      setJustPublished({ list: draft, at: now.toISOString() });
      clearDraft();
      setDraft(null);
      setPub({ state: 'done', url: res.url });
      void doc.refetch();
    } catch (e) {
      // http 래퍼가 오류 메시지에서 토큰을 지운다
      setPub({ state: 'error', message: (e as Error).message });
    }
  };
  const discard = () => {
    if (!window.confirm(t('sim.discardConfirm'))) return;
    clearDraft();
    setDraft(null);
  };

  // 보기 모드: 반영된 상황이 오면 상황 1(가장 오래된 것)을 자동으로 연다
  const autoOpened = useRef(false);
  useEffect(() => {
    if (canEdit || autoOpened.current || published.length === 0) return;
    autoOpened.current = true;
    loadFav(published, published.length - 1);
  }, [canEdit, published, loadFav]);

  const at = anim ?? SIM_PHASES;
  const phase = anim == null ? -1 : Math.min(SIM_PHASES - 1, Math.floor(at));
  const phaseLabels =
    s.scenario === 'serve'
      ? ['sim.phaseServe', 'sim.phaseReceive', 'sim.phaseSet', 'sim.phaseAttack']
      : ['sim.phaseOppAttack', 'sim.phaseDig', 'sim.phaseSet', 'sim.phaseAttack'];
  const pickWhat = pick
    ? 'id' in pick
      ? t(`sim.pickWhat.${pick.kind}`, { who: ctx.label(pick.id) })
      : t(`sim.pickWhat.${pick.kind}`)
    : '';

  return (
    <SimContext.Provider value={ctx}>
      <div className={styles.page}>
        <h1 className="sr-only">{t('sim.title')}</h1>
        {admin ? (
          <div
            className={styles.adminBar}
            data-dirty={dirty || undefined}
            data-testid="sim-admin-bar"
          >
            <strong>{editMode ? t('sim.adminEdit') : t('sim.adminPreview')}</strong>
            <span className={styles.adminStatus} role="status">
              {pub.state === 'busy'
                ? t('sim.publishing')
                : pub.state === 'error'
                  ? t('sim.publishError', { error: pub.message })
                  : dirty
                    ? t('sim.dirty')
                    : pub.state === 'done'
                      ? t('sim.published')
                      : t('sim.clean')}
              {pub.state === 'done' && !dirty && (
                <>
                  {' '}
                  <a href={pub.url} target="_blank" rel="noreferrer">
                    {t('sim.commitLink')}
                  </a>
                </>
              )}
            </span>
            <span className={styles.grow} />
            <button
              type="button"
              className={styles.btn}
              aria-pressed={!editMode}
              onClick={() => {
                setEditMode((v) => !v);
                setPick(null);
              }}
            >
              {editMode ? t('sim.previewView') : t('sim.backToEdit')}
            </button>
            {editMode && (
              <>
                <button
                  type="button"
                  className={styles.btn}
                  disabled={!dirty || pub.state === 'busy'}
                  onClick={discard}
                >
                  {t('sim.discard')}
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={!dirty || pub.state === 'busy'}
                  onClick={() => void publish()}
                  data-testid="sim-publish"
                >
                  {t('sim.publish')}
                </button>
              </>
            )}
          </div>
        ) : (
          <p className={styles.viewNote}>{t('sim.viewNote')}</p>
        )}
        <div className={styles.layout}>
          {/* 왼쪽 */}
          <div className={styles.col}>
            <FavoritesCard
              favorites={favorites}
              active={activeName}
              onSave={saveFav}
              onLoad={(i) => loadFav(favorites, i)}
              onDelete={deleteFav}
            />
            <PlayerCard />
            {canEdit && <LineupCard />}
            <RotationCard />
            {canEdit && <SubCard />}
          </div>

          {/* 가운데: 상황 탭 + 코트 */}
          <div className={`${styles.col} ${styles.courtCol}`}>
            <div className={styles.tabs} role="tablist" aria-label={t('sim.tabs')}>
              {favorites.length === 0 ? (
                <span className={styles.empty}>
                  {canEdit ? t('sim.tabsEmpty') : t('sim.favEmptyView')}
                </span>
              ) : (
                // 오래된 것부터 상황 1, 2 …
                [...favorites]
                  .map((f, i) => ({ f, i }))
                  .reverse()
                  .map(({ f, i }, k) => (
                    <button
                      key={`${f.name}-${f.savedAt}`}
                      type="button"
                      role="tab"
                      aria-selected={f.name === activeName}
                      title={f.name}
                      onClick={() => loadFav(favorites, i)}
                    >
                      <strong>{t('sim.situation', { n: k + 1 })}</strong>
                      <small>{f.name}</small>
                    </button>
                  ))
              )}
            </div>
            <Card
              title={t('card.simCourt.title')}
              k="card.simCourt"
              actions={
                canEdit && (
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => {
                      setPick(null);
                      ctx.update((st) => ({
                        ...st,
                        plan: { ...st.plan, [st.rotation]: { starts: {}, moves: {} } },
                      }));
                    }}
                  >
                    {t('sim.resetPositions')}
                  </button>
                )
              }
            >
              <div className={styles.badges}>
                <span className={styles.badge}>{`P${s.rotation}`}</span>
                <span className={styles.badge}>
                  {s.scenario === 'serve' ? t('sim.badgeServe') : t('sim.badgeAttack')}
                </span>
                <span className={styles.teamTag} data-side="away">
                  {t('sim.opp')}
                </span>
                <span className={styles.teamTag} data-side="home">
                  {t('sim.ours', { team: ctx.teamName })}
                </span>
              </div>
              <SimCourt anim={anim} showAngle={showAngle} />
              {pick && (
                <p className={styles.pickBanner} role="status">
                  {t('sim.pickBanner', { what: pickWhat })}
                </p>
              )}
              <ul className={styles.legend}>
                <li>{t('sim.legendStart')}</li>
                <li>{t('sim.legendMove')}</li>
                <li>{t('sim.legendBall')}</li>
                <li>{t('sim.legendFocus')}</li>
              </ul>

              {/* 재생 막대 */}
              <div className={styles.player}>
                <div className={styles.row}>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => (playing ? setPlaying(false) : play())}
                    data-testid="sim-play"
                  >
                    {playing ? t('sim.pause') : t('sim.play')}
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    onClick={() => {
                      setAnim(0);
                      setPlaying(true);
                    }}
                  >
                    {t('sim.restart')}
                  </button>
                  <span className={styles.grow} />
                  <button
                    type="button"
                    className={styles.btn}
                    aria-pressed={repeat}
                    onClick={() => setRepeat((v) => !v)}
                  >
                    {t('sim.repeat')}
                  </button>
                  <button
                    type="button"
                    className={styles.btn}
                    aria-pressed={showAngle}
                    onClick={() => setShowAngle((v) => !v)}
                  >
                    {t('sim.angle')}
                  </button>
                  <Segmented
                    label={t('sim.speed')}
                    options={SPEEDS.map((v) => ({ value: v, label: `${v.toFixed(1)}x` }))}
                    value={speed}
                    onChange={setSpeed}
                  />
                </div>
                <div className={styles.timeline}>
                  <span>{t('sim.seconds', { s: at.toFixed(1) })}</span>
                  <input
                    type="range"
                    min={0}
                    max={SIM_PHASES * 100}
                    value={Math.round(at * 100)}
                    aria-label={t('sim.timeline')}
                    onChange={(e) => {
                      setPlaying(false);
                      setAnim(Number(e.target.value) / 100);
                    }}
                  />
                  <span>{t('sim.seconds', { s: SIM_PHASES.toFixed(1) })}</span>
                </div>
                <ol className={styles.phases}>
                  {phaseLabels.map((k, i) => (
                    <li key={k} data-on={i === phase || undefined}>
                      {t(k)}
                    </li>
                  ))}
                </ol>
              </div>
            </Card>
          </div>

          {/* 오른쪽: 관리자는 설정, 보기 모드는 상황 정보 */}
          <div className={styles.col}>
            {canEdit ? (
              <>
                <OppCard />
                <MovesCard />
                <ChainCard />
              </>
            ) : (
              <InfoCard />
            )}
          </div>
        </div>
      </div>
    </SimContext.Provider>
  );
}
