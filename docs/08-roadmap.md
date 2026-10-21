# 08. 개발 순서와 Claude Code 프롬프트

> 마일스톤 하나 = Claude Code 세션 하나(또는 몇 개). 각 마일스톤 끝에 **완료 기준**을 모두 통과해야 다음으로 넘어간다.
> 프롬프트는 그대로 복사해 Claude Code 에 붙여넣는다. 시작 전 `CLAUDE.md` 와 `docs/` 를 Claude Code 가 읽는다.

## 전체 흐름

| # | 마일스톤 | 결과물 | 대략 |
|---|---|---|---|
| M0 | 프로젝트 뼈대 | Vite+React+TS, 라우팅, 테마·i18n 토대, CI 테스트 | 반나절 |
| M1 | 엔진: 파싱·기본 통계 | `src/engine` + 기준값 테스트 통과 | 1일 |
| M2 | 개발용 데이터 생성 | `npm run data:fixture` → `public/data-dev/` | 반나절 |
| M3 | 공통 UI | Card, InfoTip, FilterBar, WarningBanner, Court, 차트 테마 | 1일 |
| M4 | 경기 화면 (P1) | M-1, 2, 4~9 | 1~2일 |
| M5 | 대회 화면 (P1) | T-1~5 (경기요약 visual 포함) | 1일 |
| M6 | 팀·선수 화면 (P1) | G-1~5, P-1~4 | 1~2일 |
| M7 | 관리자 동기화 | Drive 읽기 → 계산 → GitHub 커밋 | 1~2일 |
| M8 | 배포·인증 | Cloudflare Pages + Access 연결, 실제 데이터로 점검 | 반나절 |
| M9 | P2 분석 기능 | 승리확률, 런, 타임아웃, 랠리 체인, 서브 전략, 클러치, 스카우팅 모드, 랠리 리스트 | 2~3일 |

---

## M0. 프로젝트 뼈대

```
CLAUDE.md 와 docs/01, docs/02, docs/06 을 읽고 프로젝트 뼈대를 만들어줘.
- Vite + React 18 + TypeScript(strict), React Router, Zustand, TanStack Query, i18next, ECharts, Vitest, Playwright, ESLint, Prettier
- docs/02 §3 의 폴더 구조 그대로 빈 파일/인덱스 생성
- reference/i18n/ko.json, en.json 을 src/i18n/ 로 복사하고 i18next 설정 (기본 언어: 브라우저 언어, 저장: localStorage)
- docs/06 §3 테마 토큰을 src/theme/tokens.css 로, data-theme 전환 + OS 기본값 + localStorage 저장
- 헤더: 로고, 네비(대회·경기·팀·선수), KO|EN 토글, 라이트/다크 토글, "마지막 업데이트" 자리
- 라우트 5개(/c, /m, /t, /p, /admin)는 빈 페이지
- npm scripts: dev, build, test, test:e2e, lint
- 하드코딩 한국어/영어 문자열이 JSX 에 있으면 lint 에러가 나도록 설정
끝나면 npm run build, npm test, npm run lint 가 모두 통과하는지 확인해줘.
```
**완료 기준**: 세 명령 통과 / 언어·테마 토글이 새로고침 후에도 유지 / 브라우저 다크 모드에서 처음 열면 다크.

## M1. 엔진: 파싱·기본 통계

```
docs/03-vsm-format.md, docs/04-data-model.md, docs/05-metrics.md 를 읽고 src/engine 을 구현해줘.
- reference/types.ts 를 src/engine/types.ts 로 옮겨 사용
- parse → normalize → computeStats → buildMatchDoc (docs/04 §4). 모두 순수 함수
- docs/05 의 §1(기본 지표), §2(득점 원천·경기요약 visual), §3(사이드아웃/브레이크/로테이션), §4(페이즈·클러치), §5(세터 배분), §11(블로커 수) 먼저
- reference/reference_metrics.py 가 정답 구현이다. 계산 방식이 애매하면 이 파일을 따른다
- tests/engine/golden.test.ts: tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm 을 넣어 tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json 의 같은 이름 필드와 값이 모두 같은지 검사 (meta, warnings, matchSummary, pointSources, teams, players, sideoutBreak, phase, clutch, setterDistribution, attackByBlockers)
- 반올림은 docs/05 §0 규칙
값이 다르면 기준값을 고치지 말고 원인을 찾아 엔진을 고쳐줘. 기준값이 틀렸다고 판단되면 고치기 전에 나에게 이유를 설명해줘.
```
**완료 기준**: 기준값 테스트 통과 / 홈 전체득점 87, 원정 89 / 홈 사이드아웃 68.5% / `MATCH_INCOMPLETE` 경고 1개.

## M2. 개발용 데이터 생성

```
scripts/build-fixture-data.ts 를 만들어줘 (npm run data:fixture).
- tests/fixtures/*.vsm 을 읽어 src/engine 으로 MatchDoc, CompetitionDoc, index.json 을 만들어 public/data-dev/ 에 저장
- 대회는 하나("Fixture Cup")로 묶는다
- 앱은 개발 모드(import.meta.env.DEV)에서 /data-dev/, 배포 빌드에서 /data/ 를 읽는다 (src/data/paths.ts 한 곳에서)
- public/data-dev/ 는 .gitignore
- src/data 에 TanStack Query 훅: useIndex, useCompetition(id), useMatch(id), useMatches(ids)
```
**완료 기준**: `npm run data:fixture && npm run dev` 후 헤더에 마지막 업데이트 시각 표시.

## M3. 공통 UI

```
docs/06 §1, §3, §4, §5, §8 을 읽고 공통 컴포넌트를 만들어줘.
- Card(제목, InfoTip 키, 설명, children), InfoTip(help.<k>.what/formula/read, 빈 줄 생략, 마우스·키보드·탭 지원)
- FilterBar: 화면별로 보여줄 필터를 prop 으로 받음(docs/06 §5 표), 상태는 Zustand + URL 쿼리 동기화
- src/engine/filters.ts: Filters → Rally[] 거르기 (세트, 로테이션=분석 팀 기준, 점수 상황 docs/05 §4.2). 페이즈는 공격 집계에서만 적용. 단위 테스트 포함
- WarningBanner(코드 + 값 → i18n warn.* 문구)
- Court(SVG, docs/03 §5.3 구역 배치, src/config/court.ts 좌표 변환, 화살표·히트맵 레이어, 결정적 흩뿌림)
- src/theme/echartsTheme.ts: CSS 변수에서 색을 읽어 ECharts 테마 생성, 테마 변경 시 차트 다시 그림
- 컴포넌트 미리보기용 /dev/components 페이지(개발 모드에서만)
```
**완료 기준**: 라이트·다크 모두에서 미리보기 페이지 확인 / 필터 바꾸면 URL 바뀌고, URL 붙여넣으면 같은 필터 복원.

## M4. 경기 화면

```
docs/01 §5 경기 단위의 P1 항목(M-1, M-2, M-4~M-9)과 docs/06 §6.3 배치대로 /m/:matchId 를 만들어줘.
- MATCH_INCOMPLETE 경고 배너
- 득점 흐름: 세트 탭, 계단형 점수 차, 타임아웃 ▼·교체 ◆ (호버에 내용), 최장 연속득점 구간 음영
- 팀 비교 박스스코어: 세트별/전체 전환
- 로테이션: 팀 탭, 가장 약한 사이드아웃 로테이션 강조
- 서브 맵 / 공격 방향 맵: Court 컴포넌트 사용, 효과 색 + 아이콘 범례, 서버·선수·콤비 선택
- 모든 카드에 InfoTip, 모든 차트에 호버 툴팁(값 + 시도 수)
- 필터(세트·로테이션·페이즈·점수 상황) 적용
- Playwright 스모크: 픽스처 경기 화면에서 전체득점 87·89 표시, 언어 전환 시 카드 제목이 영어로 바뀜
```
**완료 기준**: 스모크 통과 / 375px 폭에서 가로 스크롤 없음(표 안 제외) / 화면 수치가 기준값과 일치 (prototype.html 은 배치 참고용. 반올림·승리확률이 옛 방식이라 일부 값이 다르다).

## M5. 대회 화면

```
docs/01 §5 대회 단위(T-1~T-5)와 docs/06 §6.1, §6.2 를 구현해줘.
- MatchSummaryBars 컴포넌트: reference/match-summary-reference.png 형식 그대로 (가운데 라벨, 양쪽 값, 바깥쪽 막대, 범실은 적은 쪽 굵게)
- 순위표: docs/05 §12 (승점 규칙은 src/config/standings.ts), incomplete 경기 제외 안내
- 팀 랭킹(지표 선택 막대) + 사이드아웃×브레이크 산점도, 선수 리더보드(포지션·최소 시도 필터), 경기 목록
- 대회 화면은 CompetitionDoc 만 사용 (MatchDoc 를 불러오지 않음)
- 픽스처가 1경기뿐이니, 테스트용으로 같은 vsm 의 팀을 바꾼 가짜 경기 3개를 만드는 테스트 헬퍼로 집계(합산 방식, 정렬)를 단위 테스트
```
**완료 기준**: 팀 랭킹 값이 "시도 합산" 방식임을 테스트로 확인 / 경기 목록 클릭 → 요약 갱신 → 경기 화면 이동.

## M6. 팀·선수 화면

```
docs/01 §5 팀 단위 P1(G-1~G-5), 선수 단위(P-1~P-4)와 docs/06 §6.4, §6.5 를 구현해줘.
- 세터 배분: 상황 × 타깃 100% 누적 막대(막대 안 값 라벨), 로테이션 × 타깃 히트맵, 예측 불가 지수 (docs/05 §5)
- 선수 화면 포지션별 맞춤 뷰: src/config/positions.ts 임시 매핑, "포지션(추정)" 배지, 다른 포지션 뷰로 바꿔 보기
- 대회 범위 선택(?c=), 기간·상대팀 필터
```
**완료 기준**: 홈팀 세터 배분 all = F55 B23 C14 P6 S2 / 선수 #16 블로커 수별 값이 기준값과 일치.

## M7. 관리자 동기화

```
docs/01 §6, docs/02 §4~§6 을 읽고 /admin 과 src/sync 를 구현해줘.
- 설정 저장(localStorage): Drive 루트 폴더 ID, owner/repo, branch, GitHub 토큰(저장 후 마스킹, 다시 표시 안 함)
- Google Identity Services 토큰 모델 로그인 (drive.readonly), 스크립트는 /admin 에서만 로드
- drive.ts: 폴더·파일 목록(페이지네이션), 파일 다운로드, meta.json, 401 재시도·403 백오프
- pipeline.ts: manifest 비교 → 미리보기 → 실행(동시 다운로드 4개, 진행률) → 바뀐 대회만 CompetitionDoc 재생성 → index/manifest
- github.ts: Git Data API 로 커밋 1개(추가·수정·삭제), 422 시 재시도 3회
- 전체 다시 만들기, 경고 목록(파일별)
- 네트워크 호출은 fetch 래퍼 하나로 모으고, Vitest 에서 목(mock)으로 pipeline 전체 흐름 테스트 (추가 1·변경 1·삭제 1 시나리오 → 생성되는 tree 항목 검증)
토큰이 콘솔·에러 메시지·커밋 내용에 절대 찍히지 않게 해줘.
```
**완료 기준**: 목 테스트 통과 / 실제 Drive·GitHub 로 1회 성공(분석관과 함께) / 같은 상태에서 다시 누르면 "바뀐 파일이 없습니다".

## M8. 배포·인증

```
docs/07-setup-guide.md 4~5장을 기준으로 배포 점검 체크리스트를 실행해줘.
- 빌드 산출물에 토큰·이메일·로컬 경로가 없는지 검색
- /data/index.json 을 no-store 로, 나머지는 ?v=generatedAt 으로 불러오는지
- SPA 새로고침(/m/... 에서 F5)이 404 가 아닌지
- 배포 URL 을 시크릿 창으로 열면 Access 로그인 화면이 나오는지 (내가 확인하고 결과를 알려줄게)
```

## M9. P2 분석 기능

한 번에 하나씩 요청한다. 각 기능은 docs/05 의 해당 절을 엔진 → 기준값 테스트 → 화면 순으로 만든다.

```
docs/05 §6 승리확률을 구현해줘. 듀스 닫힌 해, 파라미터는 이전 경기 + 베이지안 축소(k=30), 이전 경기가 없으면 리그 기본값.
기준값 winProbability.unitCases 와 leagueDefault.curve 를 테스트로 검증하고, 경기 화면에 곡선 + 승부처 Top 5 카드를 추가해줘.
```
```
docs/05 §7 런 분석과 §8.1 타임아웃 표를 구현하고 기준값 runs, timeouts 로 테스트한 뒤 경기 화면에 카드 2개를 추가해줘.
```
```
docs/05 §9 랠리 체인을 구현하고 기준값 rallyChain 으로 테스트한 뒤 Sankey + 기대값 표 카드를 추가해줘.
```
```
docs/05 §10 서브 전략·리시브 구역, §4.2 클러치를 팀 화면에 추가하고 기준값 serveTargets, receptionZones, clutch 로 테스트해줘.
```
```
docs/01 G-8 상대 스카우팅 모드를 만들어줘. 상대 팀 선택 → 그 팀 경기만 모아 세터 배분·주 공격수 Top 3·서브 타깃·약한 로테이션 4개 카드, A4 가로 인쇄 레이아웃.
```
```
docs/01 M-13 랠리 리스트를 만들어줘. 필터 적용, 세트·점수·서브팀·승리팀·플레이 코드 요약, 페이지네이션. 영상 열은 자리만 두고 비활성.
```

## 작업 중 원칙 (모든 마일스톤 공통)

- 지표 정의를 바꿔야 하면: docs/05 → reference/reference_metrics.py → 기준값 재생성(`python3 reference/reference_metrics.py tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json`) → 엔진 순서로 바꾸고 커밋 메시지에 이유를 적는다.
- 새 화면 문구는 ko/en 두 사전에 함께 추가한다.
- 새 카드는 `help.card.*` 툴팁 문구를 함께 추가한다.
