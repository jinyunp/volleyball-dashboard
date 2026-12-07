// 세터 배분 워크시트 카드 (docs/05 §5.1): DataVolley "Setter Dist." 양식
// 줄 = 콜 묶음(Total, K1/D, K7, R2, R4), 열 = 세터 위치(전체, S1, S6, S5, S4, S3, S2)
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import { formatStat } from '../../components/format';
import { InfoTip } from '../../components/InfoTip';
import { Segmented } from '../../components/Segmented';
import { WORKSHEET_CALL_GROUPS, WORKSHEET_ROTATIONS } from '../../config/setterWorksheet';
import {
  setterWorksheet,
  WORKSHEET_TARGETS,
  worksheetBox,
  type WorksheetBand,
  type WorksheetBox,
} from '../../engine/analysis/setterWorksheet';
import { FOCUS } from '../../engine/team';
import type { Rally } from '../../engine/types';
import styles from './SetterWorksheetCard.module.css';

/** 화면에서 고르는 리시브 상황 묶음 */
const BAND_SETS = {
  good: ['good'],
  goodOk: ['good', 'ok'],
  ok: ['ok'],
  poor: ['poor'],
  transition: ['transition'],
  all: ['good', 'ok', 'poor', 'transition'],
} as const satisfies Record<string, readonly WorksheetBand[]>;
type BandSet = keyof typeof BAND_SETS;
const BAND_KEYS = Object.keys(BAND_SETS) as BandSet[];

/** 0% 는 반올림 없이 0%, 값 없음(분모 0)도 워크시트처럼 0% */
const pctText = (v: number | null) => `${v === null ? 0 : formatStat(Math.round(v), false)}%`;

function Box({ box, tag, first }: { box: WorksheetBox; tag: string; first: boolean }) {
  const { t } = useTranslation();
  const max = Math.max(...WORKSHEET_TARGETS.map((k) => box.targets[k].sets));
  return (
    <table className={`${styles.box} ${first ? styles.first : ''}`}>
      <tbody>
        <tr className={styles.hd}>
          <th scope="col" className={styles.tag}>
            {tag}
          </th>
          <td>{box.sets}</td>
          <td>{pctText(box.killPct)}</td>
          <td>{pctText(box.eff)}</td>
        </tr>
        <tr>
          {WORKSHEET_TARGETS.map((k) => (
            <th key={k} scope="col" className={styles.lab}>
              {t(`worksheet.target.${k}`)}
            </th>
          ))}
        </tr>
        <tr className={styles.dist}>
          {WORKSHEET_TARGETS.map((k) => {
            const c = box.targets[k];
            if (!box.sets) return <td key={k}>----</td>;
            // 칸 안에서 가장 많이 간 방향이 가장 진하다 (값 ÷ 칸 최댓값)
            const heat = max ? Math.round((c.sets / max) * 70) : 0;
            return (
              <td
                key={k}
                style={{ background: `color-mix(in srgb, var(--critical) ${heat}%, transparent)` }}
                data-top={c.sets > 0 && c.sets === max ? '' : undefined}
              >
                {pctText(c.dist)}
              </td>
            );
          })}
        </tr>
        <tr>
          {WORKSHEET_TARGETS.map((k) => (
            <td key={k}>{box.targets[k].sets}</td>
          ))}
        </tr>
        <tr>
          {WORKSHEET_TARGETS.map((k) => (
            <td key={k}>{pctText(box.targets[k].killPct)}</td>
          ))}
        </tr>
      </tbody>
    </table>
  );
}

export function SetterWorksheetCard({
  rallies,
  filtered,
  actions,
}: {
  rallies: Rally[];
  filtered: boolean;
  actions?: ReactNode;
}) {
  const { t } = useTranslation();
  const [band, setBand] = useState<BandSet>('good');
  const entries = useMemo(() => setterWorksheet(rallies, FOCUS), [rallies]);
  const bands = BAND_SETS[band];
  const rows = [
    { call: undefined, label: null },
    ...WORKSHEET_CALL_GROUPS.map((g) => ({ call: g.id, label: g.label })),
  ];
  const cols = [undefined, ...WORKSHEET_ROTATIONS];

  return (
    <Card
      title={t('card.setterWorksheet.title')}
      k="card.setterWorksheet"
      filtered={filtered}
      actions={
        <>
          <Segmented
            label={t('worksheet.bandLabel')}
            value={band}
            onChange={setBand}
            options={BAND_KEYS.map((b) => ({ value: b, label: t(`worksheet.band.${b}`) }))}
          />
          {actions}
        </>
      }
    >
      <div className={styles.scroll}>
        <div className={styles.grid} data-testid="setter-worksheet">
          {rows.map((row, ri) => (
            <div key={row.call ?? 'total'} className={styles.row}>
              <div className={styles.rowlab}>
                {ri === 0 && (
                  <>
                    <span />
                    <span />
                    <span>
                      {t('worksheet.dist')}
                      <InfoTip k="worksheet.dist" />
                    </span>
                    <span>
                      {t('worksheet.ras')}
                      <InfoTip k="worksheet.ras" />
                    </span>
                    <span>
                      {t('worksheet.killPct')}
                      <InfoTip k="worksheet.killPct" />
                    </span>
                  </>
                )}
              </div>
              {cols.map((rot) => (
                <Box
                  key={rot ?? 'all'}
                  first={ri === 0}
                  tag={
                    ri > 0
                      ? row.label!
                      : rot === undefined
                        ? t(`worksheet.tag.${band}`)
                        : t('worksheet.setterAt', { n: rot })
                  }
                  box={worksheetBox(entries, { bands, call: row.call, rotation: rot })}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className={styles.note}>
        {t('worksheet.head')}
        <InfoTip k="worksheet.head" />
        <span className={styles.ramp} aria-hidden="true">
          {[0, 18, 35, 53, 70].map((h) => (
            <i
              key={h}
              style={{ background: `color-mix(in srgb, var(--critical) ${h}%, transparent)` }}
            />
          ))}
        </span>
        {t('worksheet.heat')}
      </p>
    </Card>
  );
}
