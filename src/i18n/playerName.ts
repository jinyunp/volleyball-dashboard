// 화면에 보이는 선수 이름 (KO/EN). 선수정보 시트(names.json) → 국문 추정 표(src/config/playerNames.ts) → 원본 이름.
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { playerNameKo } from '../config/playerNames';
import { useNamesDoc } from '../data/queries';
import { displayPlayerName } from '../names/roster';
import { toAppLanguage } from './index';

export function usePlayerDisplayName(): (p: { code: string | null; name: string }) => string {
  const { i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const names = useNamesDoc().data;
  return useCallback((p) => displayPlayerName(names, p, lang, playerNameKo), [names, lang]);
}
