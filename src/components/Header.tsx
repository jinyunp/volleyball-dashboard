import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, toAppLanguage } from '../i18n';
import { formatKst } from '../i18n/format';
import { lastPath, sectionOf, type Section } from '../state/lastPath';
import { useThemeStore } from '../theme/theme';
import styles from './Header.module.css';

const NAV: { section: Section; key: string }[] = [
  { section: 'c', key: 'nav.competition' },
  { section: 'm', key: 'nav.match' },
  { section: 't', key: 'nav.team' },
  { section: 'p', key: 'nav.player' },
  { section: 's', key: 'nav.simulation' },
];

interface HeaderProps {
  /** index.generatedAt (ISO). 데이터 로딩 전·없음이면 undefined */
  generatedAt?: string;
}

export function Header({ generatedAt }: HeaderProps) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggle);

  const { pathname } = useLocation();
  const current = sectionOf(pathname);
  const ref = useRef<HTMLElement>(null);

  // 헤더 높이 → CSS 변수 (필터 줄을 헤더 바로 아래에 고정하기 위해)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () =>
      document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const updated = generatedAt ? formatKst(generatedAt, lang) : t('app.lastUpdatedNone');
  const themeLabel = theme === 'dark' ? t('theme.toLight') : t('theme.toDark');

  return (
    <header ref={ref} className={styles.header}>
      <div className={`container ${styles.bar}`}>
        <Link to="/" className={styles.brand} aria-label={t('app.home')}>
          <span aria-hidden="true">🏐</span>
          <span>{t('app.title')}</span>
        </Link>

        <nav className={styles.nav} aria-label={t('nav.label')}>
          {/* 탭마다 마지막으로 본 화면으로 (필터·선택 유지) */}
          {NAV.map((item) => (
            <Link
              key={item.section}
              to={lastPath(item.section)}
              className={current === item.section ? `${styles.link} ${styles.active}` : styles.link}
              aria-current={current === item.section ? 'page' : undefined}
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>

        <div className={styles.tools}>
          <span className={styles.updated} data-testid="last-updated">
            {t('app.lastUpdated', { time: updated })}
          </span>

          <div className={styles.seg} role="group" aria-label={t('lang.label')}>
            {LANGUAGES.map((l) => (
              <button
                key={l}
                type="button"
                className={l === lang ? styles.on : undefined}
                aria-pressed={l === lang}
                title={t(`lang.${l}`)}
                onClick={() => void i18n.changeLanguage(l)}
              >
                {t(`lang.${l}Short`)}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={styles.iconBtn}
            onClick={toggleTheme}
            aria-label={themeLabel}
            title={themeLabel}
            data-testid="theme-toggle"
          >
            <span aria-hidden="true">{theme === 'dark' ? '☀' : '🌙'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
