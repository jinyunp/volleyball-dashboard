// 화면에 보이는 선수 이름: 한국어 화면이면 국문 이름 (src/config/playerNames.ts, 없으면 원본 이름)
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { playerNameKo } from '../config/playerNames';
import { toAppLanguage } from './index';

export function usePlayerDisplayName(): (p: { code: string | null; name: string }) => string {
  const { i18n } = useTranslation();
  const ko = toAppLanguage(i18n.resolvedLanguage) === 'ko';
  return useCallback((p) => (ko ? playerNameKo(p) : p.name), [ko]);
}
