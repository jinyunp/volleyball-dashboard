// 화면에 보이는 팀 이름 (KO/EN). 선수정보 시트 '팀목록' 탭(names.json) → 국문 추정 표(src/config/teamNames.ts) → 원본 이름.
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { teamNameKo } from '../config/teamNames';
import { useNamesDoc } from '../data/queries';
import { displayTeamName } from '../names/roster';
import { toAppLanguage } from './index';

export function useTeamDisplayName(): (name: string) => string {
  const { i18n } = useTranslation();
  const lang = toAppLanguage(i18n.resolvedLanguage);
  const names = useNamesDoc().data;
  return useCallback(
    (name: string) => displayTeamName(names, name, lang, teamNameKo),
    [names, lang],
  );
}
