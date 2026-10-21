import { Link, NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, toAppLanguage } from '../i18n';
import { formatKst } from '../i18n/format';
import { useThemeStore } from '../theme/theme';
import styles from './Header.module.css';

const NAV = [
  { to: '/c', key: 'nav.competition' },
  { to: '/m', key: 'nav.match' },
  { to: '/t', key: 'nav.team' },
  { to: '/p', key: 'nav.player' },
] as const;

interface HeaderProps {
  /** index.generatedAt (ISO). 데이터 로딩 전·없음이면 undefined */
  generatedAt?: string;
}

export function Header({ generatedAt }: HeaderProps) {
  const { t, i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggle);

  const updated = generatedAt ? formatKst(generatedAt, lang) : t('app.lastUpdatedNone');
  const themeLabel = theme === 'dark' ? t('theme.toLight') : t('theme.toDark');

  return (
    <header className={styles.header}>
      <div className={`container ${styles.bar}`}>
        <Link to="/" className={styles.brand} aria-label={t('app.home')}>
          <span aria-hidden="true">🏐</span>
          <span>{t('app.title')}</span>
        </Link>

        <nav className={styles.nav} aria-label={t('nav.label')}>
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                isActive ? `${styles.link} ${styles.active}` : styles.link
              }
            >
              {t(item.key)}
            </NavLink>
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
