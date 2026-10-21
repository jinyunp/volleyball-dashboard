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
└─ matches/{matchId}.json           # MatchDoc — 경기·팀·선수 화면
```

- 모든 JSON 은 `schemaVersion: 1` 을 가진다. 구조를 바꾸면 숫자를 올리고, 앱은 모르는 버전이면 "관리자에게 업데이트 요청" 안내를 띄운다.
- 캐시: `index.json` 은 `cache: 'no-store'`, 나머지는 `?v=${index.generatedAt}` 쿼리를 붙여 불러온다.
- 용량 예상: MatchDoc 약 80~120KB. 시즌 300경기여도 경기 화면은 필요한 파일만 받는다. (Cloudflare Pages 제한: 파일당 25MiB, 사이트당 2만 개)

## 3. 식별자 규칙

| 대상 | ID | 규칙 |
|---|---|---|
| 대회 | `c_${folderId 앞 10자}` | Drive 폴더 ID 기반. 폴더 이름을 바꿔도 ID 유지 |
| 경기 | `20261009-HYUN26-TJ` | `startDate`(KST 기준 날짜) + 홈 코드 + 원정 코드. 같은 날 같은 대진이 또 있으면 `-2`, `-3` |
| 팀 | `HYUN26` | vsm `team.*.code`. 별칭으로 통합 (§5) |
| 선수 | `HYUN26:KMG-97` | `팀코드:선수코드`. 선수코드가 없으면 `HYUN26:#6` |

- 파일 이름(`46_HYUNDAI vs TIANJIN.vsm`)은 표시용으로만 쓴다. 분석관이 파일 이름을 바꿔도 ID 는 그대로다.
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

## 5. 팀 별칭

시즌마다 팀 코드가 바뀔 수 있다 (`HYUN26` 처럼 연도가 붙음). `public/config/team-aliases.json` 으로 통합한다.

```json
{ "HYUNDAI": ["HYUN25", "HYUN26"] }
```
- 키 = 대표 코드, 값 = 같은 팀으로 볼 코드 목록. 파일이 없으면 별칭 없이 동작.
- 이 파일은 분석관이 GitHub 에서 직접 고치거나, 관리자 화면의 "팀 별칭" 편집으로 커밋한다 (2차 기능).

## 6. 포지션 (보류 항목 처리)

- 원본 `position`(0~4)은 `positionCode` 로 그대로 보존한다.
- 화면용 `position` 은 `src/config/positions.ts` 의 임시 매핑으로 만든다: `0=L, 1=OH, 2=OP, 3=MB, 4=S`.
- `libero` 목록에 있는 선수는 매핑과 상관없이 `L`.
- 매핑이 확정되면 이 설정 파일만 바꾸고 다시 동기화한다. **포지션별 맞춤 뷰는 이 값을 쓰므로, 선수 화면에서 "포지션(추정)" 표시를 붙인다.**

## 7. 경기 결과

| 상태 | 조건 | 순위표 처리 (기본값) |
|---|---|---|
| `home` / `away` | 한 팀이 3세트 승리 | 정상 반영 |
| `incomplete` | 어느 팀도 3세트를 이기지 못함 | 승패·승점에서 제외, 세트·점수 득실과 모든 기록 지표에는 포함. 순위표 아래에 "미확정 경기 n건" 표시 |

경기 화면 상단에는 경고 문구만 띄운다 (docs/06 §7). 순위표 처리 방식은 `docs/09-open-questions.md` 에서 확정한다.
