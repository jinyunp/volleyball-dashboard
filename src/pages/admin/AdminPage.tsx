// 관리자 화면 /admin (docs/01 §6, docs/06 §6.6). 메뉴에 노출하지 않는다.
// GitHub 토큰: 이 브라우저 localStorage 에만, 저장 후 화면에 다시 보여주지 않는다.
// Google 토큰: 메모리에만 (googleAuth). 오류 메시지는 화면에 띄우기 전에 한 번 더 redact.
import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Grid } from '../../components/Card';
import { warningValues } from '../../components/format';
import { useIndex } from '../../data/queries';
import { createDrive } from '../../sync/drive';
import { createGitHub } from '../../sync/github';
import { createGoogleTokenProvider, loadGis } from '../../sync/googleAuth';
import { createHttp, redact } from '../../sync/http';
import {
  preview as makePreview,
  run as runSync,
  warningsFromIndex,
  type FileWarning,
  type Preview,
  type Progress,
  type SyncDeps,
  type SyncResult,
} from '../../sync/pipeline';
import {
  clearToken,
  googleClientId,
  hasToken,
  loadSettings,
  parseFolderId,
  parseRepo,
  parseSheetId,
  readToken,
  saveSettings,
  saveToken,
  type AdminSettings,
} from '../../sync/settings';
import { AccessCard } from './AccessCard';
import { NamesCard } from './NamesCard';
import styles from './admin.module.css';

export default function AdminPage() {
  const { t } = useTranslation();
  const ids = {
    folder: useId(),
    repo: useId(),
    branch: useId(),
    token: useId(),
    sheet: useId(),
    players: useId(),
  };
  const clientId = googleClientId();
  const google = useMemo(() => (clientId ? createGoogleTokenProvider(clientId) : null), [clientId]);
  const index = useIndex();

  const [settings, setSettings] = useState<AdminSettings>(loadSettings);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenSaved, setTokenSaved] = useState(hasToken);
  const [notice, setNotice] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pv, setPv] = useState<Preview | null>(null);
  const [result, setResult] = useState<SyncResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Google 로그인 스크립트는 이 화면에서만 불러온다
  useEffect(() => {
    if (clientId) loadGis().catch(() => setError(t('admin.error', { message: 'Google sign-in' })));
  }, [clientId, t]);

  const repoOk = !!parseRepo(settings.repo);
  const ready = !!google && signedIn && tokenSaved && repoOk && !!settings.rootFolderId;
  const secrets = () => [readToken(), google?.secretForRedaction()];
  const errorText = (e: unknown) =>
    t('admin.error', { message: redact(e instanceof Error ? e.message : String(e), secrets()) });
  const fail = (e: unknown) => setError(errorText(e));

  function deps(): SyncDeps {
    const repo = parseRepo(settings.repo)!;
    const token = readToken()!;
    const http = createHttp({ secrets });
    return {
      drive: createDrive(http, google!),
      github: createGitHub(http, { ...repo, branch: settings.branch || 'main', token }),
      rootFolderId: settings.rootFolderId,
    };
  }

  const progressText = (p: Progress) =>
    p.stage === 'download'
      ? t('admin.progress.download', { done: p.done, total: p.total })
      : p.stage === 'upload'
        ? t('admin.uploadProgress', { done: p.done, total: p.total })
        : t(`admin.progress.${p.stage}`);

  async function doPreview(rebuild = false): Promise<Preview | null> {
    setError(null);
    setResult(null);
    setBusy(t('admin.working'));
    try {
      const p = await makePreview(deps(), { rebuild });
      setPv(p);
      return p;
    } catch (e) {
      fail(e);
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function doRun(p: Preview) {
    setError(null);
    try {
      const r = await runSync(deps(), p, (x) => setBusy(progressText(x)));
      setResult(r);
      setPv(null);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  }

  const onRun = () => {
    if (!pv) return;
    if (window.confirm(t('admin.runConfirm', pv.counts))) void doRun(pv);
  };
  const onRebuild = async () => {
    if (!window.confirm(t('admin.rebuildConfirm'))) return;
    const p = await doPreview(true);
    if (p) await doRun(p);
  };

  const warnings: FileWarning[] = result ? result.warnings : warningsFromIndex(index.data ?? null);
  const changedItems = pv?.items.filter((i) => i.status !== 'unchanged') ?? [];

  return (
    <div className={styles.page}>
      <h1 className={styles.h1}>{t('admin.title')}</h1>
      <Grid>
        <Card title={t('card.adminSettings.title')} k="card.adminSettings" span={6}>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault();
              const next = {
                ...settings,
                rootFolderId: parseFolderId(settings.rootFolderId),
                accessSheetId: parseSheetId(settings.accessSheetId),
                playerSheetId: parseSheetId(settings.playerSheetId),
              };
              saveSettings(next);
              setSettings(loadSettings());
              if (tokenInput.trim()) {
                saveToken(tokenInput);
                setTokenInput(''); // 저장 후 바로 비운다 (다시 표시 안 함)
                setTokenSaved(true);
              }
              setNotice(t('admin.saved'));
            }}
          >
            <label htmlFor={ids.folder}>{t('admin.driveFolder')}</label>
            <input
              id={ids.folder}
              value={settings.rootFolderId}
              placeholder={t('admin.folderPlaceholder')}
              onChange={(e) => setSettings({ ...settings, rootFolderId: e.target.value })}
            />
            <label htmlFor={ids.repo}>{t('admin.repo')}</label>
            <input
              id={ids.repo}
              value={settings.repo}
              aria-invalid={!!settings.repo && !repoOk}
              onChange={(e) => setSettings({ ...settings, repo: e.target.value })}
            />
            {!!settings.repo && !repoOk && <p className={styles.error}>{t('admin.repoInvalid')}</p>}
            <label htmlFor={ids.branch}>{t('admin.branch')}</label>
            <input
              id={ids.branch}
              value={settings.branch}
              onChange={(e) => setSettings({ ...settings, branch: e.target.value })}
            />
            <label htmlFor={ids.sheet}>{t('admin.accessSheet')}</label>
            <input
              id={ids.sheet}
              value={settings.accessSheetId}
              placeholder={t('admin.accessSheetPlaceholder')}
              onChange={(e) => setSettings({ ...settings, accessSheetId: e.target.value })}
            />
            <label htmlFor={ids.players}>{t('admin.playerSheet')}</label>
            <input
              id={ids.players}
              value={settings.playerSheetId}
              placeholder={t('admin.playerSheetPlaceholder')}
              onChange={(e) => setSettings({ ...settings, playerSheetId: e.target.value })}
            />
            <label htmlFor={ids.token}>{t('admin.token')}</label>
            <input
              id={ids.token}
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={tokenInput}
              placeholder={t('admin.tokenPlaceholder')}
              onChange={(e) => setTokenInput(e.target.value)}
            />
            <div className={styles.tokenState} data-testid="token-state">
              {tokenSaved ? (
                <>
                  <span aria-hidden="true">●●●●</span> {t('admin.tokenSaved')}
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => {
                      clearToken();
                      setTokenSaved(false);
                    }}
                  >
                    {t('admin.clearToken')}
                  </button>
                </>
              ) : (
                t('admin.tokenMissing')
              )}
            </div>
            <div className={styles.row}>
              <button type="submit" className={styles.primary}>
                {t('admin.save')}
              </button>
              {notice && <span className={styles.muted}>{notice}</span>}
            </div>
          </form>
        </Card>

        <Card title={t('card.adminSync.title')} k="card.adminSync" span={6}>
          {!clientId ? (
            <p className={styles.error}>{t('admin.clientIdMissing')}</p>
          ) : (
            <div className={styles.row}>
              {signedIn ? (
                <>
                  <span>{t('admin.signedIn')}</span>
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => {
                      google?.signOut();
                      setSignedIn(false);
                    }}
                  >
                    {t('admin.signOut')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.primary}
                  onClick={() =>
                    void google
                      ?.get()
                      .then(() => setSignedIn(true))
                      .catch(fail)
                  }
                >
                  {t('admin.signIn')}
                </button>
              )}
            </div>
          )}

          {!ready && <p className={styles.muted}>{t('admin.needSettings')}</p>}
          <div className={styles.row}>
            <button type="button" disabled={!ready || !!busy} onClick={() => void doPreview()}>
              {t('admin.preview')}
            </button>
            <button
              type="button"
              className={styles.primary}
              disabled={!ready || !!busy || !pv?.hasChanges}
              onClick={onRun}
            >
              {t('admin.run')}
            </button>
            <button
              type="button"
              className={styles.danger}
              disabled={!ready || !!busy}
              onClick={() => void onRebuild()}
            >
              {t('admin.rebuild')}
            </button>
          </div>

          {busy && (
            <p className={styles.progress} role="status">
              {busy}
            </p>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          {pv && (
            <div className={styles.preview} data-testid="preview">
              <p className={styles.counts}>
                {t('admin.added', { n: pv.counts.added })} ·{' '}
                {t('admin.changed', { n: pv.counts.changed })} ·{' '}
                {t('admin.removed', { n: pv.counts.removed })} ·{' '}
                {t('admin.unchanged', { n: pv.counts.unchanged })}
              </p>
              {!pv.hasChanges ? (
                <p className={styles.muted}>{t('admin.noChanges')}</p>
              ) : (
                <div className={styles.scroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>{t('admin.file')}</th>
                        <th>{t('admin.competition')}</th>
                        <th>{t('admin.status')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {changedItems.map((it) => (
                        <tr key={it.fileId}>
                          <td>{it.name}</td>
                          <td>{it.competitionName}</td>
                          <td data-status={it.status}>{t(`admin.statusLabel.${it.status}`)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {result && (
            <div className={styles.done} role="status">
              <p>
                {t('admin.done')} {t('admin.failed', { n: result.failed })}
              </p>
              <a href={result.commit.url} target="_blank" rel="noreferrer">
                {t('admin.viewCommit')}
              </a>
            </div>
          )}
        </Card>

        <AccessCard
          ready={!!google && signedIn && tokenSaved && repoOk}
          sheetId={settings.accessSheetId}
          drive={() => createDrive(createHttp({ secrets }), google!)}
          github={() => deps().github}
          errorText={errorText}
        />

        <NamesCard
          ready={!!google && signedIn && tokenSaved && repoOk}
          sheetId={settings.playerSheetId}
          drive={() => createDrive(createHttp({ secrets }), google!)}
          github={() => deps().github}
          errorText={errorText}
        />

        <Card
          title={t('card.adminWarnings.title')}
          k="card.adminWarnings"
          description={result ? t('admin.lastRun') : t('admin.currentData')}
        >
          {warnings.length === 0 ? (
            <p className={styles.muted}>{t('admin.noWarnings')}</p>
          ) : (
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>{t('admin.file')}</th>
                    <th>{t('admin.competition')}</th>
                    <th>{t('admin.warnings')}</th>
                  </tr>
                </thead>
                <tbody>
                  {warnings.map((w, i) => (
                    <tr key={i}>
                      <td>{w.fileName}</td>
                      <td>{w.competitionName}</td>
                      <td>
                        <span aria-hidden="true">⚠ </span>
                        {t(`warn.${w.warning.code}`, warningValues(w.warning))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </Grid>
    </div>
  );
}
