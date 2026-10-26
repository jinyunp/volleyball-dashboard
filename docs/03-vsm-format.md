# 03. VolleyStation `.vsm` 원본 형식

> 근거: `tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm` (version 1, indoor) 를 전수 분석한 결과.
> **(확정)** 은 데이터로 검증된 것, **(추정)** 은 DataVolley 관례에서 유추한 것, **(보류)** 는 의미를 아직 정하지 않은 것.
> 파서는 (보류) 필드를 **버리지 말고 원본 그대로 보존**한다.

## 1. 파일

- 확장자 `.vsm`, 내용은 UTF-8 **JSON 텍스트** (압축 없음). 경기당 약 260KB.
- 최상위 키

| 키 | 타입 | 설명 |
|---|---|---|
| `gameType` | string | `"indoor"` |
| `version` | int | 파일 포맷 버전. 현재 `1`. **1이 아니면 경고 후 파싱 시도** |
| `startDate` | ISO string (UTC) | 경기 시작 시각. 화면 표시는 Asia/Seoul 로 변환 |
| `createdAt` | ISO string | 파일 생성 시각 |
| `comment` | string | 자유 메모 (summary / match description / coach … 섹션 텍스트) |
| `setterCalls[]` | array | 세터 콜 코드 사전 |
| `attackCombinations[]` | array | 공격 콤비 코드 사전 |
| `team.home`, `team.away` | object | 팀·선수 명단 |
| `scout.sets[]` | array | 세트별 이벤트 |
| `scout.video.path` | string | 영상 파일 경로 (분석관 PC의 로컬 경로. 예: `D:\\46_HYUNDAI 2_2 TIANJIN_20261009.mp4`) |

**대회 정보는 파일에 없다.** 대회는 Google Drive 의 상위 폴더 이름으로 정한다 (docs/02 참고).

## 2. 팀과 선수 — `team.home` / `team.away`

| 키 | 예 | 설명 |
|---|---|---|
| `code` | `HYUN26`, `TJ` | 팀 식별 코드. **여러 경기를 묶는 키**. 시즌마다 바뀔 수 있으므로 별칭 설정을 둔다 (docs/04 §5) |
| `shortCode` | `HYU`, `TIA` | 화면 표시용 약어 |
| `name` | `HYUNDAI` | 팀 이름 |
| `libero` | `[14, 67]` | 리베로 등번호 목록 |
| `staff.coach` … | `{firstName, lastName}` | 스태프 |
| `players[]` | | 아래 |

`players[]`

| 키 | 예 | 설명 |
|---|---|---|
| `shirtNumber` | `6` | 등번호. **플레이 기록(`plays[].player`)은 이 번호로 선수를 가리킨다** |
| `code` | `KMG-97` | 선수 식별 코드. 시즌을 넘어 선수를 추적하는 키 |
| `lastName`, `firstName` | `Kim`, `Myeonggwan` | 로마자 이름 |
| `position` | `0`~`4` | 포지션 코드 **(보류)**. 임시 매핑 `0=L, 1=OH, 2=OP, 3=MB, 4=S` (추정). 예외: 6번 김명관은 `4` 인데 실제로는 라이트 공격을 함 |
| `isForeign` | `true` | 외국인 선수 여부 |

⚠️ **같은 등번호가 양 팀에 있을 수 있다** (예: 14번 = 현대 리베로 / 텐진 선수). 선수 키는 반드시 `팀 + 등번호` (가공 후에는 `팀코드:선수코드`).

## 3. 세트 — `scout.sets[]`

| 키 | 설명 |
|---|---|
| `score.home`, `score.away` | 세트 최종 점수 |
| `startingLineup.home/away.positions` | `{"1": 33, "2": 12, … "6": 10}` 코트 위치(1~6) → 등번호. 리베로 제외 |
| `startingLineup.*.setterAt` | 세터가 서 있는 위치(1~6) = **로테이션 번호 P1~P6** |
| `events[]` | 시간순 이벤트 목록 |

### 세트 수와 경기 결과
- 한 팀이 3세트를 이기지 못한 채 파일이 끝날 수 있다 (예: 픽스처는 4세트 2:2 로 끝남).
- 이 경우 `MATCH_INCOMPLETE` 경고를 만들고 경기 화면 상단에 표시한다 (docs/06 §7).

## 4. 이벤트 — `scout.sets[].events[]`

모든 이벤트에 `lineup`(그 시점의 양 팀 라인업·세터 위치)과 `score`가 있다. 이벤트 종류는 아래 키 중 **하나만** 가진다.

| 종류 | 키 | 픽스처 건수 | 설명 |
|---|---|---|---|
| 랠리 | `exchange` | 176 | `{plays[], point}`. `point` = 랠리를 이긴 팀 (`*`/`a`) |
| 타임아웃 | `timeout` | 8 | `{team}` |
| 교체 | `substitution` | 24 | `{team, playerIn, playerOut}` (등번호) |

### 시점 규칙 (확정)
- 랠리 이벤트의 `lineup` = **그 랠리가 진행될 때의 라인업** (랠리 직전 상태).
  - 예: 1세트 첫 랠리는 원정 `setterAt=6`, 원정이 사이드아웃한 뒤 다음 랠리는 `setterAt=5`.
- 랠리 이벤트의 `score` = **그 랠리가 끝난 뒤 점수**. 랠리 전 점수는 직전 랠리의 `score` (세트 첫 랠리는 0:0).
- 타임아웃·교체 이벤트의 `score` = 그 시점 점수. 이벤트 순서상 앞에 있는 랠리 수 = `afterRally`.

## 5. 플레이 — `exchange.plays[]`

랠리 안의 터치를 순서대로 기록한다. **첫 플레이는 항상 서브(`S`)** (픽스처 176/176).

| 키 | 타입 | 픽스처 분포 | 설명 |
|---|---|---|---|
| `team` | `*` \| `a` | | `*`=홈, `a`=원정 (확정) |
| `player` | string | `"09"` | 등번호, 두 자리 0 채움 문자열 → 정수로 변환 |
| `skill` | char | E 218, A 206, S 176, R 146, B 105, D 87, F 21 | 기술 (아래 표) |
| `effect` | char | `!` 213, `#` 212, `-` 204, `+` 179, `=` 117, `/` 34 | 평가 (아래 표) |
| `hitType` | char | T, Q, H, M, O, N | 볼 타입. 서브·리시브에서는 서브 종류 (추정) |
| `skillType` | char | | 기술 세부 유형 (추정) |
| `combination` | string | `PA`, `K1` … | 공격(`A`)이면 공격 콤비 코드, 세트(`E`)이면 세터 콜 코드 |
| `targetAttacker` | char | F 110, B 45, C 32, P 13, S 4 | 세트(`E`)에서 토스를 받은 공격수 위치 |
| `startZone`, `startSubZone` | int, `A`~`D` | | 시작 구역·세부구역 |
| `endZone`, `endSubZone` | int, `A`~`D` | | 도착 구역·세부구역 |
| `players` | int 0~4 | 2:167, 1:62, 3:41, 4:24, 0:17 | **공격 시 블로커 수** (블로킹 플레이에도 있음) |
| `special` | char | N, S, O, F, X, L, A, Z, R, U | 특수 코드 **(보류)** |
| `custom` | string | `1`~`5`(서브), `__C`(세트), `____N` 등(공격) | 팀 자체 코드 **(보류)** |
| `code` | string | 3건 | 원본 스카우팅 코드 문자열 (예: `a9EH+K1B3A9,2`). 일부에만 있음 |
| `time` | int | 최대 60530 | **영상 타임스탬프, 0.1초 단위** (추정: 60530 → 약 1시간 41분) |
| `originalTime` | int | | 입력 시각 기준 시간 (영상 싱크 전 값으로 추정) |
| `_id` | string | | 플레이 고유 ID |

### 5.1 기술 `skill` (확정)

| 코드 | 기술 | 비고 |
|---|---|---|
| `S` | 서브 | 랠리의 첫 플레이 |
| `R` | 리시브 | 서브를 받는 첫 터치 |
| `E` | 세트(토스) | `targetAttacker`, `combination`(세터 콜) |
| `A` | 공격 | `combination`(공격 콤비), `players`(블로커 수) |
| `B` | 블로킹 | 상대 공격 직후, 수비팀 기록 |
| `D` | 디그 | |
| `F` | 프리볼 | |

### 5.2 평가 `effect` (기술별 의미, DataVolley 관례 기준)

| 기술 | `#` | `+` | `!` | `-` | `/` | `=` |
|---|---|---|---|---|---|---|
| S 서브 | 에이스 | 상대 리시브 나쁨 | 상대 리시브 보통 | 상대 리시브 좋음 | 상대 오버패스 유도 | 범실 |
| R 리시브 | 완벽 | 좋음 | 보통 (속공 제한) | 나쁨 | 오버패스 | 범실 (에이스 허용) |
| E 세트 | 완벽 | 좋음 | 보통 | 나쁨 | (드묾) | 범실 |
| A 공격 | 득점 | 좋음 (상대 수비 어려움) | 보통 (커버됨) | 나쁨 (상대 쉽게 수비) | 상대 블로킹에 차단 | 범실 |
| B 블로킹 | 블로킹 득점 | 유효 블로킹 (우리 쪽으로 떨어짐) | 터치 | 나쁨 | (드묾) | 블로킹 범실 (블록아웃 등) |
| D 디그 | 완벽 | 좋음 | 보통 | 나쁨 | 상대 코트로 넘어감 | 실패 |
| F 프리볼 | 완벽 | 좋음 | 보통 | 나쁨 | | 실패 |

> 서브 `+`/`-` 의 방향(누구 기준 좋음인지)은 팀 기준이 다를 수 있다. 지표 계산에서는 서브 `#`, `=` 만 사용하므로 영향이 없다.

### 5.3 코트 구역 `zone` (DataVolley 9구역, 각 코트 기준)

```
          네트
  ┌─────┬─────┬─────┐
  │  4  │  3  │  2  │   전위
  ├─────┼─────┼─────┤
  │  7  │  8  │  9  │   중간
  ├─────┼─────┼─────┤
  │  5  │  6  │  1  │   후위 (엔드라인 쪽)
  └─────┴─────┴─────┘
```
- 각 팀은 **자기 코트를 이 그림 방향**으로 본다. 공격·서브의 `endZone` 은 **상대 코트 기준 번호**.
- 세부구역 `A~D` 는 구역을 4등분한 사분면 (확정, docs/09 Q5). 자기 코트 기준 `A`=엔드라인 쪽 오른쪽, `B`=네트 쪽 오른쪽, `C`=네트 쪽 왼쪽, `D`=엔드라인 쪽 왼쪽. 화면에서 중앙선 아래 팀은 A 우하·B 우상·C 좌상·D 좌하, 위 팀은 A 좌상·B 좌하·C 우하·D 우상. 값은 `src/config/court.ts` 의 `SUBZONE_POS`.
- 서브 `startZone` 은 서브 위치(1, 6, 5, 7, 9 …), 리시브 `startZone/SubZone` 은 리시브한 위치 (= 서브 도착 위치와 같은 구역, 확정).

### 5.4 세터 타깃 `targetAttacker` (확정)

| 코드 | 의미 |
|---|---|
| `F` | 레프트 (앞 4번 쪽) |
| `B` | 라이트 (2번 쪽, 후위 라이트 포함) |
| `C` | 센터 (속공) |
| `P` | 파이프 (후위 중앙) |
| `S` | 세터 (2단 공격·덤프) |

### 5.5 공격 콤비 사전 (`attackCombinations[]`, 픽스처 21개)

| 코드 | 이름 | hitType | 타깃 | 시작 |
|---|---|---|---|---|
| PA | Left C | T | F | 4C |
| PS | Left High Ball | H | F | 4C |
| PD | Left C (Short) | N | F | 4 |
| PV | Left Backrow High | H | F | 7C |
| PZ | Left Backrow | T | F | 7C |
| PJ | Right C | T | B | 2B |
| PK | Right High | H | B | 2B |
| PH | Right C (Short) | N | B | 2C |
| PC | Right Backrow | T | B | 9B |
| PN | Right Backrow High | H | B | 9B |
| PW | A Quick | Q | C | 3B |
| PQ | B Quick | Q | C | 4B |
| PE | Long A Quick | Q | C | 3C |
| PU | Back A Quick | Q | C | 2C |
| XG | B-A Quick | Q | C | 3C |
| PX | Pipe | M | P | 8C |
| PB | Pipe High Ball | H | P | 8 |
| PP | Setter Tip | O | S | 3 |
| P1 | Direct Attack | O | – | 3 |
| P2 | Backrow High Ball | H | – | 8 |
| P3 | Front High Ball | H | – | 3 |

**콤비 사전은 파일마다 다를 수 있다.** 하드코딩하지 말고 각 파일의 `attackCombinations` 를 읽어 쓴다. 속공 판정은 `hitType == "Q"`.

### 5.6 세터 콜 사전 (`setterCalls[]`, 픽스처 12개)

`K1` A Quick, `K2` Back A Quick, `K7` B Quick, `KD` Long A Quick, `KE` No First Tempo, `KF` Set in 5, `KG` B-A Quick, `KM` Shifted to 2, `KN` Set in 6, `KO` Set in 1, `KP` Shifted to 4, `KX` No Tempo.
각 콜에는 `area[{zone, subZone}]` 가 있다. 콤비와 마찬가지로 파일에서 읽는다.

## 6. 파서가 지켜야 할 것

1. 알 수 없는 키는 무시하되 **에러로 중단하지 않는다**.
2. `plays[].player` 가 명단에 없으면 `UNKNOWN_PLAYER` 경고를 남기고 등번호로만 표시한다.
3. 첫 플레이가 `S` 가 아닌 랠리는 `RALLY_WITHOUT_SERVE` 경고를 남기고, 서브팀 관련 지표(사이드아웃/브레이크)에서만 뺀다.
4. `version != 1` → `UNKNOWN_VERSION` 경고.
5. `special`, `custom`, `code`, `skillType`, `originalTime` 은 가공 데이터에 원본 그대로 싣는다 (나중에 의미가 정해지면 바로 쓸 수 있도록).
