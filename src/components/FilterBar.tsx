// 공통 필터 바 (docs/06 §1, §5). 상태는 Zustand(useFilterStore), URL 쿼리와 동기화 (useFilterUrlSync)
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Filters, Round } from '../engine/types';
import { roundLabel } from '../i18n/format';
import { useFilterStore } from '../state/filterStore';
import { type FilterKey } from './filterConfig';
import { InfoTip } from './InfoTip';
import { ROTATION_ORDER } from '../config/rotation';
import styles from './FilterBar.module.css';

const ROTATIONS = ROTATION_ORDER;
const PHASES = ['sideout', 'breakpoint'] as const;
const SCORES = ['leading', 'tied', 'trailing', 'after20', 'deuce'] as const;

export interface FilterBarProps {
  show: readonly FilterKey[];
  /** 고를 수 있는 라운드 (파일 이름의 1R_ …). 비어 있으면 라운드 필터를 숨긴다 */
  rounds?: Round[];
  /** 고를 수 있는 세트 번호 (기본 1~5) */
  sets?: number[];
  /** 상대팀 후보 */
  opponents?: { code: string; name: string }[];
  /** 선발 라인업 후보 (팀 화면). value = engine/lineup.ts lineupKey */
  lineups?: { value: string; label: string }[];
}

function toggle<T>(list: T[] | undefined, v: T): T[] {
  const s = new Set(list);
  if (s.has(v)) s.delete(v);
  else s.add(v);
  return [...s];
}

export function FilterBar({
  show,
  rounds = [],
  sets = [1, 2, 3, 4, 5],
  opponents = [],
  lineups = [],
}: FilterBarProps) {
  const { t } = useTranslation();
  const filters = useFilterStore((s) => s.filters);
  const setFilters = useFilterStore((s) => s.setFilters);
  const reset = useFilterStore((s) => s.reset);
  const vis = Object.fromEntries(show.map((k) => [k, true])) as Partial<Record<FilterKey, true>>;
  const active = Object.keys(filters).length > 0;

  return (
    <div className={styles.bar} role="search" aria-label={t('filter.label')}>
      {vis.round && rounds.length > 0 && (
        <Group label={t('filter.round')} tip="filter.round">
          <Seg
            on={!filters.rounds?.length}
            onClick={() => setFilters({ rounds: undefined })}
            label={t('filter.all')}
          />
          {rounds.map((n) => (
            <Seg
              key={n}
              on={!!filters.rounds?.includes(n)}
              onClick={() => setFilters({ rounds: toggle(filters.rounds, n) })}
              label={roundLabel(t, n)}
            />
          ))}
        </Group>
      )}

      {vis.set && (
        <Group label={t('filter.set')}>
          <Seg
            on={!filters.sets?.length}
            onClick={() => setFilters({ sets: undefined })}
            label={t('filter.all')}
          />
          {sets.map((n) => (
            <Seg
              key={n}
              on={!!filters.sets?.includes(n)}
              onClick={() => setFilters({ sets: toggle(filters.sets, n) })}
              label={String(n)}
              aria={t('filter.setN', { n })}
            />
          ))}
        </Group>
      )}

      {vis.rotation && (
        <Group label={t('filter.rotation')} tip="filter.rotation">
          <Seg
            on={!filters.rotations?.length}
            onClick={() => setFilters({ rotations: undefined })}
            label={t('filter.all')}
          />
          {ROTATIONS.map((n) => (
            <Seg
              key={n}
              on={!!filters.rotations?.includes(n)}
              onClick={() => setFilters({ rotations: toggle(filters.rotations, n) })}
              label={t('filter.rotationN', { n })}
            />
          ))}
        </Group>
      )}

      {vis.phase && (
        <Group label={t('filter.phase.label')} tip="filter.phase">
          <Seg
            on={!filters.phase}
            onClick={() => setFilters({ phase: undefined })}
            label={t('filter.phase.all')}
          />
          {PHASES.map((p) => (
            <Seg
              key={p}
              on={filters.phase === p}
              onClick={() => setFilters({ phase: filters.phase === p ? undefined : p })}
              label={t(`filter.phase.${p}`)}
            />
          ))}
        </Group>
      )}

      {vis.score && (
        <SelectGroup
          label={t('filter.score.label')}
          tip="filter.score"
          value={filters.scoreState ?? ''}
          onChange={(v) => setFilters({ scoreState: (v || undefined) as Filters['scoreState'] })}
          options={[
            { value: '', label: t('filter.all') },
            ...SCORES.map((s) => ({ value: s, label: t(`filter.score.${s}`) })),
          ]}
        />
      )}

      {vis.opponent && (
        <SelectGroup
          label={t('filter.opponent')}
          value={filters.opponents?.[0] ?? ''}
          onChange={(v) => setFilters({ opponents: v ? [v] : undefined })}
          options={[
            { value: '', label: t('filter.all') },
            ...opponents.map((o) => ({ value: o.code, label: o.name })),
          ]}
        />
      )}

      {vis.lineup && (
        <SelectGroup
          label={t('filter.lineup')}
          tip="filter.lineup"
          // 지금 보는 팀의 조합이 아니면 적용되지 않으므로 "전체"로 보인다
          value={lineups.find((o) => o.value === filters.lineup)?.value ?? ''}
          onChange={(v) => setFilters({ lineup: v || undefined })}
          options={[{ value: '', label: t('filter.all') }, ...lineups]}
        />
      )}

      {vis.period && <PeriodGroup filters={filters} setFilters={setFilters} />}

      {active && (
        <button type="button" className={styles.reset} onClick={reset}>
          {t('filter.clear')}
        </button>
      )}
    </div>
  );
}

function Group({ label, tip, children }: { label: string; tip?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className={styles.group}>
      <span className={styles.label}>
        {/* 그룹 이름은 글자만 (InfoTip 버튼 글자가 섞이지 않게) */}
        <span id={id}>{label}</span>
        {tip && <InfoTip k={tip} />}
      </span>
      <div className={styles.seg} role="group" aria-labelledby={id}>
        {children}
      </div>
    </div>
  );
}

function Seg({
  on,
  onClick,
  label,
  aria,
}: {
  on: boolean;
  onClick: () => void;
  label: string;
  aria?: string;
}) {
  return (
    <button
      type="button"
      className={on ? styles.on : undefined}
      aria-pressed={on}
      aria-label={aria}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function SelectGroup({
  label,
  tip,
  value,
  onChange,
  options,
}: {
  label: string;
  tip?: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <div className={styles.group}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      {tip && <InfoTip k={tip} />}
      <select
        id={id}
        className={styles.select}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function PeriodGroup({
  filters,
  setFilters,
}: {
  filters: Filters;
  setFilters: (p: Partial<Filters>) => void;
}) {
  const { t } = useTranslation();
  const [from, to] = filters.dateRange ?? ['', ''];
  const set = (f: string, tt: string) => setFilters({ dateRange: f || tt ? [f, tt] : undefined });
  return (
    <Group label={t('filter.period')}>
      <input
        type="date"
        className={styles.select}
        aria-label={t('filter.from')}
        value={from}
        max={to || undefined}
        onChange={(e) => set(e.target.value, to)}
      />
      <span className={styles.dash} aria-hidden="true">
        –
      </span>
      <input
        type="date"
        className={styles.select}
        aria-label={t('filter.to')}
        value={to}
        min={from || undefined}
        onChange={(e) => set(from, e.target.value)}
      />
    </Group>
  );
}
