// 선수 정보 카드 (docs/04 §8): '선수정보' 시트 미리보기 → 반영 (public/data/names.json 커밋 1개).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import type { NamesWarning } from '../../names/roster';
import type { Drive } from '../../sync/drive';
import type { GitHub } from '../../sync/github';
import {
  PlayerSheetNotFoundError,
  publishNames,
  readPlayerSheet,
  type PlayerSheetRead,
} from '../../sync/names';
import styles from './admin.module.css';

interface Props {
  ready: boolean;
  sheetId: string;
  drive: () => Drive;
  github: () => GitHub;
  errorText: (e: unknown) => string;
}

export function NamesCard({ ready, sheetId, drive, github, errorText }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<PlayerSheetRead | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onPreview() {
    setError(null);
    setDone(null);
    setBusy(true);
    try {
      setRead(await readPlayerSheet(drive(), sheetId));
    } catch (e) {
      setRead(null);
      setError(
        e instanceof PlayerSheetNotFoundError
          ? t('names.sheetNotFound', { name: e.message })
          : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onPublish() {
    if (!read) return;
    if (!window.confirm(t('names.publishConfirm', { n: read.playerCount }))) return;
    setError(null);
    setBusy(true);
    try {
      setDone((await publishNames(github(), read)).url);
      setRead(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const warnText = (w: NamesWarning) =>
    w.code === 'NAMES_NO_TEAM_TAB' ? t(`warn.${w.code}`) : t(`warn.${w.code}`, { ...w });

  return (
    <Card
      title={t('card.adminNames.title')}
      k="card.adminNames"
      description={t('names.description')}
    >
      <div className={styles.row}>
        <button type="button" disabled={!ready || busy} onClick={() => void onPreview()}>
          {t('names.preview')}
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={!ready || busy || !read}
          onClick={() => void onPublish()}
        >
          {t('names.publish')}
        </button>
      </div>
      {busy && (
        <p className={styles.progress} role="status">
          {t('admin.working')}
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {done && (
        <div className={styles.done} role="status">
          <p>{t('names.done')}</p>
          <a href={done} target="_blank" rel="noreferrer">
            {t('admin.viewCommit')}
          </a>
        </div>
      )}
      {read && (
        <div className={styles.preview} data-testid="names-preview">
          <p className={styles.counts}>
            {t('names.count', {
              teams: read.teamCount,
              players: read.playerCount,
              missing: read.missingKo,
            })}
          </p>
          {read.warnings.map((w, i) => (
            <p key={i} className={styles.error}>
              <span aria-hidden="true">⚠ </span>
              {warnText(w)}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}
