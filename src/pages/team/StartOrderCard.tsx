// 세트 시작 오더 (G-11, docs/05 §13.2): 시작 자리 분포, 오더를 바꾼 때, 라인업시트(상대팀 × 라운드).
// 표기: S6 = P6 서브 시작, R1 = P1 리시브 시작. 계산은 engine/startOrder.ts
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { Card } from '../../components/Card';
import { StatValue } from '../../components/StatValue';
import { byRotationOrder } from '../../config/rotation';
import { pct } from '../../engine/round';
import type {
  ChangeCount,
  SheetBox,
  SheetGroup,
  StartOrder,
  StartOrderSummary,
} from '../../engine/startOrder';
import { toAppLanguage } from '../../i18n';
import { formatKstDay, roundLabel, scoreText } from '../../i18n/format';
import table from './team.module.css';
import styles from './startOrder.module.css';

/** 가장 많은 칸의 바탕 농도 (%) */
const MAX_HEAT = 45;
const SETS = [1, 2, 3, 4, 5];
/** 앞 세트와 오더가 다름 */
const CHANGED_MARK = '↻';

export function StartOrderCard({
  orders,
  sheet,
  usName,
  teamName,
  filtered,
}: {
  orders: StartOrderSummary;
  sheet: SheetGroup[];
  usName: string;
  teamName: (code: string) => string;
  filtered: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Card title={t('card.startOrder.title')} k="card.startOrder" span={12} filtered={filtered}>
      <div className={styles.top}>
        <Distribution orders={orders} />
        <Changes orders={orders} />
      </div>
      <OrderSheet sheet={sheet} usName={usName} teamName={teamName} />
    </Card>
  );
}

function Distribution({ orders }: { orders: StartOrderSummary }) {
  const { t } = useTranslation();
  const cols = byRotationOrder(orders.positions, (p) => p.position);
  const max = Math.max(1, ...cols.flatMap((c) => [c.serve, c.receive]));
  const rows = [
    { key: 'serve', label: t('startOrder.serveRow'), total: orders.serve },
    { key: 'receive', label: t('startOrder.receiveRow'), total: orders.receive },
  ] as const;
  return (
    <div className={styles.block}>
      <h4 className={styles.head}>{t('startOrder.distribution')}</h4>
      <div className={table.scrollX}>
        <table className={`${table.table} ${styles.dist}`} data-testid="order-distribution">
          <thead>
            <tr>
              <td />
              {cols.map((c) => (
                <th key={c.position} scope="col">
                  {t('filter.rotationN', { n: c.position })}
                </th>
              ))}
              <th scope="col">{t('startOrder.total')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                {cols.map((c) => {
                  const n = c[r.key];
                  const heat = (n / max) * MAX_HEAT;
                  return (
                    <td
                      key={c.position}
                      style={{
                        background: `color-mix(in srgb, var(--team-home) ${heat}%, transparent)`,
                      }}
                    >
                      <span className={styles.code}>
                        {t(`startOrder.${r.key}`, { n: c.position })}
                      </span>
                      <strong>{n}</strong>
                      <span className={styles.share}>
                        <StatValue value={pct(n, r.total)} pct unit="%" n={r.total} />
                      </span>
                    </td>
                  );
                })}
                <td>
                  <strong>{r.total}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Changes({ orders }: { orders: StartOrderSummary }) {
  const { t } = useTranslation();
  const groups: { key: string; label: string; c: ChangeCount }[][] = [
    [
      { key: 'setWon', label: t('startOrder.afterSetWon'), c: orders.afterSet.won },
      { key: 'setLost', label: t('startOrder.afterSetLost'), c: orders.afterSet.lost },
    ],
    orders.bySet
      .filter((b) => b.n > 0)
      .map((b) => ({ key: `set${b.set}`, label: t('startOrder.intoSet', { n: b.set }), c: b })),
    [
      { key: 'matchWon', label: t('startOrder.afterMatchWon'), c: orders.afterMatch.won },
      { key: 'matchLost', label: t('startOrder.afterMatchLost'), c: orders.afterMatch.lost },
    ],
  ];
  return (
    <div className={styles.block}>
      <h4 className={styles.head}>{t('startOrder.when')}</h4>
      <div className={table.scrollX}>
        <table className={`${table.table} ${styles.changes}`} data-testid="order-changes">
          <thead>
            <tr>
              <th scope="col">{t('startOrder.situation')}</th>
              <th scope="col" className={table.num}>
                {t('startOrder.changedCount')}
              </th>
              <th scope="col" className={table.num}>
                {t('startOrder.rate')}
              </th>
            </tr>
          </thead>
          {groups.map((rows, i) => (
            <tbody key={i}>
              {rows.map(({ key, label, c }) => (
                <tr key={key} data-row={key}>
                  <th scope="row">{label}</th>
                  <td className={table.num}>{`${c.changed} / ${c.n}`}</td>
                  <td className={table.num}>
                    <StatValue value={pct(c.changed, c.n)} pct unit="%" n={c.n} />
                  </td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}

function OrderSheet({
  sheet,
  usName,
  teamName,
}: {
  sheet: SheetGroup[];
  usName: string;
  teamName: (code: string) => string;
}) {
  const { t } = useTranslation();
  const hasExcluded = sheet.some((g) =>
    g.boxes.some((b) => b.rows.some((r) => r.us && !r.us.included)),
  );
  const groups = sheet.map((g) => ({ ...g, name: teamName(g.opponent) }));
  return (
    <div className={styles.block}>
      <h4 className={styles.head}>{t('startOrder.sheet')}</h4>
      <div className={styles.legend}>
        <span>{t('startOrder.legendCode')}</span>
        <span>
          <i className={styles.swatch} data-won="true" aria-hidden="true" />
          {t('startOrder.wonSet')}
        </span>
        <span>
          <span className={styles.mark}>{CHANGED_MARK}</span>
          {t('startOrder.legendChanged')}
        </span>
        {hasExcluded && <span>{t('startOrder.legendExcluded')}</span>}
      </div>
      <div className={styles.sheet} data-testid="order-sheet">
        {groups.map((g) => (
          <section key={g.opponent} className={styles.group} aria-label={g.name}>
            {g.boxes.map((b, i) => (
              <SheetTable
                key={b.match?.matchId ?? `empty-${i}`}
                box={b}
                usName={usName}
                themName={g.name}
                // 같은 라운드가 둘 이상이면 날짜로 구분
                showDate={g.boxes.filter((x) => x.round === b.round).length > 1}
              />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

function SheetTable({
  box,
  usName,
  themName,
  showDate,
}: {
  box: SheetBox;
  usName: string;
  themName: string;
  showDate: boolean;
}) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const { match, round } = box;
  const date = match ? formatKstDay(match.date, lang) : '';
  const label = [
    round === null ? '' : roundLabel(t, round, 'long'),
    showDate || round === null ? date : '',
  ]
    .filter(Boolean)
    .join(' ');
  const row = (set: number) => box.rows.find((r) => r.set === set);
  return (
    <table className={styles.box} data-round={round ?? undefined} data-empty={!match || undefined}>
      <thead>
        <tr>
          <th scope="col">
            {match ? (
              <Link
                to={`/m/${encodeURIComponent(match.matchId)}`}
                title={`${date} · ${scoreText(match.setsWon)}`}
              >
                {label}
              </Link>
            ) : (
              label
            )}
          </th>
          {SETS.map((n) => (
            <th key={n} scope="col">
              {t('filter.setN', { n })}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">{usName}</th>
          {SETS.map((n) => (
            <OrderCell
              key={n}
              set={n}
              order={row(n)?.us}
              excluded={row(n)?.us?.included === false}
            />
          ))}
        </tr>
        <tr>
          <th scope="row">{themName}</th>
          {SETS.map((n) => (
            <OrderCell
              key={n}
              set={n}
              order={row(n)?.them}
              excluded={row(n)?.us?.included === false}
            />
          ))}
        </tr>
      </tbody>
    </table>
  );
}

function OrderCell({
  set,
  order: o,
  excluded,
}: {
  set: number;
  order: StartOrder | undefined;
  excluded: boolean;
}) {
  const { t } = useTranslation();
  if (!o) return <td />;
  return (
    <td
      className={styles.cell}
      data-set={set}
      data-won={o.won ?? undefined}
      data-excluded={excluded || undefined}
      title={o.changed ? t('startOrder.legendChanged') : undefined}
    >
      {t(o.serve ? 'startOrder.serve' : 'startOrder.receive', { n: o.position })}
      {o.changed && (
        <span className={styles.mark} aria-hidden="true">
          {CHANGED_MARK}
        </span>
      )}
      <span className="sr-only">
        {[
          o.won === null ? '' : t(o.won ? 'startOrder.wonSet' : 'startOrder.lostSet'),
          o.changed ? t('startOrder.changed') : '',
        ]
          .filter(Boolean)
          .join(', ')}
      </span>
    </td>
  );
}
