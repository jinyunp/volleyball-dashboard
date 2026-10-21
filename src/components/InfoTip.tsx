// ⓘ 툴팁 (docs/06 §4): help.<k>.what / .formula / .read. 빈 줄은 표시하지 않는다.
// 데스크톱: 마우스 오버 150ms 후 / 키보드 포커스. 모바일: 탭으로 열고 바깥 탭으로 닫기. Esc 로 닫기.
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './InfoTip.module.css';

const HOVER_DELAY_MS = 150;
const FIELDS = ['what', 'formula', 'read'] as const;

export function InfoTip({ k }: { k: string }) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [alignRight, setAlignRight] = useState(false);

  const lines = FIELDS.map((f) => {
    const key = `help.${k}.${f}`;
    return { f, text: i18n.exists(key) ? t(key) : '' };
  }).filter((l) => l.text);

  const show = () => {
    const r = root.current?.getBoundingClientRect();
    if (r) setAlignRight(r.left > window.innerWidth / 2);
    setOpen(true);
  };
  const hide = () => {
    window.clearTimeout(timer.current);
    setOpen(false);
    setPinned(false);
  };

  // 열려 있을 때: 바깥 탭·클릭, Esc 로 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!lines.length) {
    if (import.meta.env.DEV) console.warn(`InfoTip: help.${k} 문구가 없습니다`);
    return null;
  }

  return (
    <span
      ref={root}
      className={styles.root}
      onMouseEnter={() => {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(show, HOVER_DELAY_MS);
      }}
      onMouseLeave={() => {
        window.clearTimeout(timer.current);
        if (!pinned) setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles.icon}
        aria-label={t('info.label')}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onFocus={show}
        onBlur={() => !pinned && setOpen(false)}
        onClick={() => {
          // 탭·클릭: 고정해서 열거나 닫기
          if (pinned) hide();
          else {
            show();
            setPinned(true);
          }
        }}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="8" cy="5" r="0.9" fill="currentColor" />
          <path d="M8 7.2v4.3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <span id={id} role="tooltip" className={`${styles.pop} ${alignRight ? styles.right : ''}`}>
          {lines.map((l) => (
            <span key={l.f} className={styles.line}>
              <span className={styles.label}>{t(`info.${l.f}`)}</span>
              <span>{l.text}</span>
            </span>
          ))}
        </span>
      )}
    </span>
  );
}
