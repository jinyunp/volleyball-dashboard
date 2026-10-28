// 화면에 보이는 팀 이름: 한국어 화면이면 국문 이름 (src/config/teamNames.ts, 없으면 원본 이름)
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { teamNameKo } from '../config/teamNames';
import { toAppLanguage } from './index';

export function useTeamDisplayName(): (name: string) => string {
  const { i18n } = useTranslation();
  const ko = toAppLanguage(i18n.resolvedLanguage) === 'ko';
  return useCallback((name: string) => (ko ? teamNameKo(name) : name), [ko]);
}
