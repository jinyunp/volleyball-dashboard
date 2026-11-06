// 접근 권한 카드 (docs/02 §7): '권한관리' 시트 미리보기 → 반영 (access/access.json 커밋 1개).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '../../components/Card';
import type { SheetWarning } from '../../access/rules';
import type { Drive } from '../../sync/drive';
import type { GitHub } from '../../sync/github';
import type { PolicySyncResponse } from '../../access/policy';
import {
  AccessSheetNotFoundError,
  publishAccess,
  readAccessSheet,
  syncAccessPolicy,
  type AccessSheetRead,
} from '../../sync/access';
import styles from './admin.module.css';

interface Props {
  ready: boolean;
  sheetId: string;
  drive: () => Drive;
  github: () => GitHub;
  /** 오류를 화면 문구로 (비밀값 지움) */
  errorText: (e: unknown) => string;
}

export function AccessCard({ ready, sheetId, drive, github, errorText }: Props) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [read, setRead] = useState<AccessSheetRead | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [policy, setPolicy] = useState<PolicySyncResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onPreview() {
    setError(null);
    setDone(null);
    setPolicy(null);
    setBusy(true);
    try {
      setRead(await readAccessSheet(drive(), sheetId));
    } catch (e) {
      setRead(null);
      setError(
        e instanceof AccessSheetNotFoundError
          ? t('access.sheetNotFound', { name: e.message })
          : errorText(e),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onPublish() {
    if (!read) return;
    if (!window.confirm(t('access.publishConfirm', { n: read.users.length }))) return;
    setError(null);
    setBusy(true);
    try {
      const r = await publishAccess(github(), read.users);
      setDone(r.url);
      // 사이트 권한(커밋) 다음에 PIN 받을 사람(Access 정책)을 맞춘다
      setPolicy(await syncAccessPolicy(read.users));
      setRead(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const warnText = (w: SheetWarning) =>
    w.code === 'ACCESS_NO_HEADER'
      ? t(`warn.${w.code}`, { column: w.column })
      : t(`warn.${w.code}`, { row: w.row, value: w.value });

  return (
    <Card
      title={t('card.adminAccess.title')}
      k="card.adminAccess"
      description={t('access.description')}
    >
      <div className={styles.row}>
        <button type="button" disabled={!ready || busy} onClick={() => void onPreview()}>
          {t('access.preview')}
        </button>
        <button
          type="button"
          className={styles.primary}
          disabled={!ready || busy || !read}
          onClick={() => void onPublish()}
          data-testid="access-publish"
        >
          {t('access.publish')}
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
          <p>{t('access.done')}</p>
          {policy && (
            <p className={policy.ok ? undefined : styles.error} data-testid="access-policy">
              <span aria-hidden="true">{policy.ok ? '✓ ' : '⚠ '}</span>
              {policy.ok
                ? t('access.policyOk', policy)
                : t(`access.policyError.${policy.error}`, { detail: policy.detail ?? '' })}
            </p>
          )}
          <a href={done} target="_blank" rel="noreferrer">
            {t('admin.viewCommit')}
          </a>
        </div>
      )}
      {read && (
        <div className={styles.preview} data-testid="access-preview">
          <p className={styles.counts}>
            {t('access.count', {
              n: read.users.length,
              admin: read.users.filter((u) => u.role === 'admin').length,
              member: read.users.filter((u) => u.role === 'member').length,
              external: read.users.filter((u) => u.role === 'external').length,
            })}
          </p>
          <p className={styles.muted}>{t('access.fixedAdmins')}</p>
          {read.warnings.map((w, i) => (
            <p key={i} className={styles.error}>
              <span aria-hidden="true">⚠ </span>
              {warnText(w)}
            </p>
          ))}
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>{t('access.colRow')}</th>
                  <th>{t('access.colName')}</th>
                  <th>{t('access.colEmail')}</th>
                  <th>{t('access.colLabel')}</th>
                  <th>{t('access.colRole')}</th>
                </tr>
              </thead>
              <tbody>
                {read.users.map((u) => (
                  <tr key={u.email}>
                    <td>{u.row}</td>
                    <td>{u.name}</td>
                    <td>{u.email}</td>
                    <td>{u.label}</td>
                    <td data-role={u.role}>{t(`access.role.${u.role}`)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Card>
  );
}
