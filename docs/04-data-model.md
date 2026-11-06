# 04. 가공 데이터 모델

> 타입 정의 원본: `reference/types.ts` → 프로젝트에서는 `src/engine/types.ts` 로 옮긴다.
> 원본 vsm 형식은 `docs/03-vsm-format.md`.

## 1. 왜 가공 데이터를 따로 두나

- 팀원 브라우저는 원본 vsm(경기당 약 260KB)을 받지 않는다. 관리자 동기화 때 **한 번 정규화·집계한 JSON** 만 받는다.
- 대회 화면은 경기별 미리 계산한 통계(`MatchStats`)만으로 그린다 → 대회 하나를 여는 데 파일 1개.
- 경기·팀·선수 화면에서 랠리 단위 필터(세트, 로테이션, 페이즈, 점수 상황)를 쓰면 그때 `MatchDoc`(랠리 포함)을 불러와 브라우저에서 다시 계산한다.

## 2. 저장 위치

```
public/data/
├─ index.json                       # DataIndex — 모든 화면이 처음 불러옴 (no-store 로 fetch)
├─ manifest.json                    # SyncManifest — 관리자 동기화 전용 (팀원 화면은 안 씀)
├─ competitions/{competitionId}.json# CompetitionDoc — 대회 화면
├─ matches/{matchId}.json           # MatchDoc — 경기·팀·선수 화면
└─ simulation.json                  # SimDoc — 전술 시뮬레이션 즐겨찾기 (관리자가 시뮬레이션 화면에서 반영)
```

- 모든 JSON 은 `schemaVersion: 1` 을 가진다. 구조를 바꾸면 숫자를 올리고, 앱은 모르는 버전이면 "관리자에게 업데이트 요청" 안내를 띄운다.
- 캐시: `index.json` 은 `cache: 'no-store'`, 나머지는 `?v=${index.generatedAt}` 쿼리를 붙여 불러온다.
- `simulation.json` (`SimDoc`, `src/engine/simulation.ts`): `{ schemaVersion: 1, updatedAt, favorites: [{ name, savedAt, state }] }`. `state` 는 불러올 때 `readSimState` 로 검증(모르는 선수·값은 기본값). 데이터 동기화는 이 파일을 건드리지 않는다. `cache: 'no-store'` 로 30초마다·창으로 돌아올 때 다시 받는다.
- 용량 예상: MatchDoc 약 80~120KB. 시즌 300경기여도 경기 화면은 필요한 파일만 받는다. (Cloudflare Pages 제한: 파일당 25MiB, 사이트당 2만 개)

## 3. 식별자 규칙

| 대상 | ID | 규칙 |
|---|---|---|
| 대회 | `c_${folderId 앞 10자}` | Drive 폴더 ID 기반. 폴더 이름을 바꿔도 ID 유지 |
| 경기 | `20261009-HYUN26-TJ` | `startDate`(KST 기준 날짜) + 홈 코드 + 원정 코드. 같은 날 같은 대진이 또 있으면 `-2`, `-3` |
| 팀 | `HYUN26` | vsm `team.*.code`. 약칭(shortCode)이 같으면 한 팀으로 자동 통합 (§5) |
| 선수 | `HYUN26:KMG-97` | `팀코드:선수코드`. 선수코드가 없으면 `HYUN26:#6` |

- 파일 이름(`46_HYUNDAI vs TIANJIN.vsm`)은 표시와 **라운드**에만 쓴다. 분석관이 파일 이름을 바꿔도 ID 는 그대로다.
- 라운드 `MatchMeta.round` (CompetitionDoc 경기 항목에도 `round`): 파일 이름 `{라운드}_{경기번호}_{팀1} vs {팀2}.vsm` 의 앞부분에서 읽는다. 없으면 `null`.

  | 파일 이름 | `round` | 표시 |
  |---|---|---|
  | `1R_01_KEPCO vs WOORI.vsm` … `6R_…` (`2R-`, `3R ` 도 허용) | `1` … `6` | 1R / 1라운드 |
  | `SPO_01_…` | `"SPO"` | 준PO / 준플레이오프 |
  | `PO_01_…` | `"PO"` | PO / 플레이오프 |
  | `CH_01_…` | `"CH"` | 챔프전 |

  정렬은 정규 라운드 번호 → SPO → PO → CH. 파일 이름을 바꾸면 다음 동기화 때 그 경기를 다시 만든다. 바뀌지 않은 경기도 동기화 때마다 파일 이름으로 라운드를 다시 읽는다(경기를 다시 받지 않고 index·CompetitionDoc 만 고친다) — 라운드 기능 이전에 반영된 경기도 다음 업데이트에서 채워진다.
- 같은 경기 ID 를 만드는 파일이 둘이면 `modifiedTime` 이 최신인 파일을 쓰고 `DUPLICATE_MATCH` 경고를 남긴다 (관리자 화면에 표시).

## 4. 변환 순서 (src/engine)

```
raw vsm JSON
  └─ parseVsm()        → 형식 검사, 경고 수집
  └─ normalize()       → Rally[] / MatchEvent[] / rosters  (docs/03 §4 시점 규칙 적용)
  └─ computeStats()    → MatchStats (필터 없음)
  └─ buildMatchDoc()   → MatchDoc
여러 MatchDoc
  └─ buildCompetitionDoc() → CompetitionDoc
  └─ buildIndex()          → DataIndex
```

모든 함수는 **순수 함수**(입력 → 출력, 부수효과 없음)로 만들어 Vitest 로 검증한다. 기준값은 `tests/golden/*.expected.json`.

## 5. 같은 팀 묶기 (자동, docs/09 Q9)

팀 코드는 시즌마다 규칙 없이 바뀐다 (`HYUN26` 은 있지만 `HYUN25` 는 없다). 그래서 코드가 아니라 **약칭**(`shortCode`, vsm 의 팀 약칭, 예: `HYU`) **또는 팀 이름**이 같으면 같은 팀으로 묶는다. 별칭 파일은 쓰지 않는다.

- 묶는 키 = `shortCode` 대문자(비어 있으면 `code`)와 팀 이름(대문자, 공백 정리). 둘 중 하나라도 같으면 같은 팀이고, 이어지면 모두 한 팀 (`engine/build.ts` 의 `teamGroupKeys`, `groupTeams`). 예: KOREAN AIR 가 25-26 V-League 에서는 `KAL`/`KAL`, 2026 Friendlymatch 에서는 `KAL26`/`KOR` → 이름으로 한 팀.
- 규칙이 바뀌면 관리자 업데이트 미리보기가 `teamsRegrouped` 로 알리고, 경기를 다시 받지 않고 index.json 의 팀만 다시 묶는다.
- `TeamMeta.code` = 가장 최근 경기의 코드 (팀 화면 주소 `/t/<code>`), `name`·`shortCode` 도 최근 경기 것.
- `TeamMeta.aliases` = 같은 팀으로 묶인 이전 코드. 예전 코드로 된 주소도 같은 팀 화면을 연다.
- 선수 ID 는 원래 경기의 팀 코드를 그대로 쓴다 (`HYUN26:7`). 시즌을 넘는 선수 추적은 Q11 (보류).
- 주의: 다른 팀이 같은 약칭이나 같은 이름을 쓰면 한 팀으로 묶인다. 그런 경우 vsm 의 약칭·이름을 고친다.

## 6. 포지션

- 원본 `position`(0~4)은 `positionCode` 로 그대로 보존한다.
- 화면용 `position` 은 `src/config/positions.ts` 의 코드 매핑으로 만든다 (확정, docs/09 Q1): `0=L, 1=OH, 2=OP, 3=MB, 4=S`.
- `libero` 목록에 있는 선수는 매핑과 상관없이 `L`.
- 대회 전체 플레이 기록(`profile`: 세트·공격·리시브·디그·속공·공격 위치 수)이 매핑과 **분명히** 다르면 기록으로 보정한다 (`POSITION_RULES`, 터치 20회 이상). 보정한 선수는 `positionBasis: 'plays'` 이고 선수 화면 배지에 "(기록으로 보정)" 을 붙인다. 그 외는 `'code'`, 리베로 목록은 `'libero'`.

## 7. 경기 결과

| 상태 | 조건 | 순위표 처리 (기본값) |
|---|---|---|
| `home` / `away` | 한 팀이 3세트 승리 | 정상 반영 |
| `incomplete` | 어느 팀도 3세트를 이기지 못함 | 승패·승점에서 제외, 세트·점수 득실과 모든 기록 지표에는 포함. 순위표 아래에 "미확정 경기 n건" 표시 |

경기 화면 상단에는 경고 문구만 띄운다 (docs/06 §7). 순위표 처리 방식은 `docs/09-open-questions.md` 에서 확정한다.

## 8. 선수·팀 이름표 — `public/data/names.json`

Drive 의 구글 시트 **`선수정보`** 가 화면 이름(KO/EN)의 기준이다. `/admin` → **선수 정보** 카드 → 시트 읽기 → 이름 반영 (커밋 1개, 약 1분).

| 탭 | 열 | 쓰임 |
|---|---|---|
| `팀목록` | 원본팀명 · 한국어팀명 · 영문팀명 · 선수 수 | 원본팀명(vsm 팀 이름, 대소문자·공백 무시) → KO/EN 팀 이름 |
| 팀별 탭 (예: `현대캐피탈`) | 소속팀 · 등번호 · 등록코드 · 한국어이름 · 영문이름 | **등록코드**(vsm `players[].code`)로 선수를 찾는다. 이적해도 코드가 같다 |

- 화면 이름 순서: 시트 → 추정 표(`src/config/playerNames.ts`, `teamNames.ts`) → 원본 vsm 이름. 한국어 화면은 한국어이름, 영어 화면은 영문이름. 빈칸이면 다음 순서로 넘어간다.
- 등번호·소속팀은 참고용(마지막 경기 기준). 경기 기록의 등번호는 vsm 값을 그대로 쓴다.
- 같은 등록코드가 두 번 나오면 먼저 나온 행만 쓰고 경고. 등록코드가 빈 행은 건너뛴다.
- 시트는 여러 탭이라 Drive 에서 xlsx 로 내보내 읽는다 (`src/sync/xlsx.ts`). 처음 내용은 `scripts/build-player-sheet.py` 로 반영된 데이터에서 만들었다 (`python3 scripts/build-player-sheet.py . 선수정보.xlsx`).

```ts
interface NamesDoc {
  schemaVersion: 1; updatedAt: string;
  teams: Record<string /* 원본팀명 대문자 */, { ko?: string; en?: string }>;
  players: Record<string /* 등록코드 */, { ko?: string; en?: string; team?: string; number?: number }>;
}
```

