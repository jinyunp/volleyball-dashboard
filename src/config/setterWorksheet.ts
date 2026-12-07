// 세터 배분 워크시트 (DataVolley "Setter Dist." 양식) 설정. 콜 묶음은 이 파일 한 곳에서만 정한다.
// 라벨은 분석관이 쓰는 워크시트 표기 그대로 (KM → R2, KP → R4).

export interface WorksheetCallGroup {
  /** 엔진·화면에서 쓰는 묶음 ID */
  id: string;
  /** 워크시트에 찍히는 라벨 (코드 표기, 번역하지 않음) */
  label: string;
  /** 이 묶음에 드는 세터 콜 코드 (setterCalls 사전의 code) */
  codes: readonly string[];
}

export const WORKSHEET_CALL_GROUPS: readonly WorksheetCallGroup[] = [
  { id: 'K1D', label: 'K1/D', codes: ['K1', 'KD'] },
  { id: 'K7', label: 'K7', codes: ['K7'] },
  { id: 'KM', label: 'R2', codes: ['KM'] },
  { id: 'KP', label: 'R4', codes: ['KP'] },
];

/** 워크시트 열 순서: 세터 위치 1 → 6 → 5 → 4 → 3 → 2 (로테이션 진행 순) */
export const WORKSHEET_ROTATIONS: readonly number[] = [1, 6, 5, 4, 3, 2];
