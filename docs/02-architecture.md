# 02. 아키텍처

## 1. 전체 구조

```
┌──────────────── Google Drive (분석관 계정) ────────────────┐
│  📁 VolleyballDashboard   ← 루트 폴더 (ID 를 관리자 설정에 입력) │
│   ├─ 📁 2026 KOVO컵/      ← 대회 = 하위 폴더 1단계            │
│   │   ├─ meta.json        (선택)                           │
│   │   └─ 46_HYUNDAI vs TIANJIN.vsm                         │
│   └─ 📁 2026-27 V리그/                                      │
└──────────────────────────┬─────────────────────────────────┘
                           │ ① Drive API v3 (drive.readonly, 분석관 OAuth 토큰)
┌──────────────────────────▼─────────────────────────────────┐
│ 분석관 브라우저  /admin                                      │
│   목록 비교(manifest) → 바뀐 vsm 다운로드 → src/engine 으로    │
│   정규화·집계 → MatchDoc / CompetitionDoc / index.json 생성    │
└──────────────────────────┬─────────────────────────────────┘
                           │ ② GitHub REST (Git Data API, fine-grained 토큰)
┌──────────────────────────▼─────────────────────────────────┐
│ GitHub 비공개 저장소  main 브랜치                              │
│   src/ (앱 코드)  +  public/data/ (가공 결과 JSON)              │
└──────────────────────────┬─────────────────────────────────┘
                           │ ③ push 마다 자동 빌드·배포 (약 1분)
┌──────────────────────────▼─────────────────────────────────┐
│ Cloudflare Pages  https://<project>.pages.dev               │
│   └ Cloudflare Access: 등록 이메일 + 일회용 코드(OTP)          │
└──────────────────────────┬─────────────────────────────────┘
                           │ ④ 정적 파일 (HTML/JS + JSON)
                     팀원 브라우저 (최대 50명)
```

**서버 코드가 없다.** 계산은 분석관 브라우저에서 한 번, 팀원은 결과 JSON 만 읽는다.

| 역할 | 담당 |
|---|---|
| 원본 데이터 보관 | Google Drive |
| 사이트 코드·변경 이력·가공 데이터 | GitHub (비공개) |
| 배포·호스팅 | Cloudflare Pages (무료 플랜: 월 500회 빌드, 동시 빌드 1개, 파일당 25MiB, 사이트당 2만 파일) |
| 접근 제어 | Cloudflare Access (Zero Trust 무료 플랜, 50명까지) |

업데이트 1회 = 커밋 1개 = 빌드 1회. 하루 몇 번 업데이트해도 월 500회 한도에 여유가 있다. 코드 수정 push 도 빌드를 쓰므로 개발 중에는 미리보기 브랜치를 활용한다.

## 2. 기술 스택

| 영역 | 선택 | 이유 |
|---|---|---|
| 빌드 | Vite + TypeScript (strict) | 정적 사이트, 빠른 개발 서버 |
| UI | React 18 + React Router | SPA. Cloudflare Pages 는 `404.html` 이 없으면 SPA 라우팅을 지원 |
| 스타일 | CSS 변수 디자인 토큰 + CSS Modules | 라이트/다크 토큰 전환 (docs/06 §3) |
| 차트 | Apache ECharts (`echarts`, SVG 렌더러) | Sankey·히트맵·계단형·산점도 모두 지원, 테마 전환 쉬움 |
| 코트 그림 | 직접 그린 SVG 컴포넌트 | 서브·공격 화살표, 구역 히트맵 |
| 상태 | Zustand (필터·언어·테마), URL 쿼리 동기화 | |
| 데이터 로딩 | TanStack Query | 캐시, 로딩/오류 상태 |
| 다국어 | i18next + react-i18next | `src/i18n/ko.json`, `en.json` (시작본: `reference/i18n/`) |
| 테스트 | Vitest (엔진 단위·기준값), Playwright (화면 스모크) | |
| 품질 | ESLint (+ i18next 하드코딩 문자열 규칙), Prettier | |

## 3. 저장소 구조 (목표)

```
/
├─ CLAUDE.md
├─ docs/                       # 이 키트의 문서
├─ reference/                  # 참고 구현·프로토타입 (빌드에 포함 안 됨)
├─ public/
│  └─ data/                    # 관리자 동기화가 커밋하는 결과 (사람이 직접 수정 금지)
├─ src/
│  ├─ engine/                  # 순수 TS. DOM·네트워크 금지
│  │  ├─ types.ts
│  │  ├─ parse.ts  normalize.ts  possessions.ts
│  │  ├─ stats/  (box.ts, pointSources.ts, sideout.ts, phase.ts, clutch.ts)
│  │  ├─ analysis/ (winProbability.ts, runs.ts, timeouts.ts, rallyChain.ts, setterDistribution.ts, serveTargets.ts)
│  │  ├─ filters.ts            # Filters → Rally[] 걸러내기
│  │  └─ build.ts              # buildMatchDoc / buildCompetitionDoc / buildIndex
│  ├─ sync/                    # 관리자 전용
│  │  ├─ googleAuth.ts  drive.ts  github.ts  pipeline.ts
│  ├─ data/                    # 팀원 화면 데이터 로더 (TanStack Query 훅)
│  ├─ config/                  # positions.ts, court.ts, standings.ts
│  ├─ i18n/                    # ko.json, en.json, index.ts
│  ├─ theme/                   # tokens.css, echartsTheme.ts
│  ├─ components/              # Card, InfoTip, FilterBar, WarningBanner, Court, charts/*
│  └─ pages/                   # CompetitionPage, MatchPage, TeamPage, PlayerPage, AdminPage, HomePage
└─ tests/
   ├─ fixtures/*.vsm
   ├─ golden/*.expected.json
   └─ e2e/
```

## 4. 업데이트(동기화) 알고리즘 — `src/sync/pipeline.ts`

```
1. 구글 로그인 → access token (1시간 유효)
2. 현재 manifest 읽기: GET {사이트}/data/manifest.json (없으면 빈 manifest)
3. Drive 목록:
   a. 루트 폴더의 하위 폴더 목록 (mimeType = application/vnd.google-apps.folder) → 대회
   b. 각 대회 폴더의 파일 목록 (name 이 .vsm 으로 끝남, trashed = false)
      fields: id, name, md5Checksum, modifiedTime, parents
   c. 각 대회 폴더의 meta.json (있으면 내용 읽기)
4. 비교: fileId 기준
   - 새 파일 → 추가 / md5Checksum 다름 → 변경 / manifest 에만 있음 → 삭제
   - "전체 다시 만들기" 면 모두 변경으로 취급
5. 미리보기 표시 (A-3) → 사용자 확인
6. 추가·변경 파일: Drive files.get?alt=media 로 다운로드 (동시 4개) → parse → normalize → MatchDoc
   - 실패한 파일은 PARSE_ERROR 로 기록하고 계속 진행
7. 바뀐 경기가 속한 대회마다 CompetitionDoc 재생성
   - 바뀌지 않은 경기의 통계는 기존 {사이트}/data/matches/{id}.json 을 읽어 stats 만 사용
8. index.json, manifest.json 재생성 (generatedAt = 지금)
9. GitHub 커밋 1개 (아래 §5). 삭제 파일은 tree 에서 sha=null
10. 완료 화면: 커밋 URL, "Cloudflare 배포 후 약 1분 뒤 반영"
```

### Drive API 호출

```
GET https://www.googleapis.com/drive/v3/files
    ?q='<folderId>' in parents and trashed = false
    &fields=nextPageToken,files(id,name,mimeType,md5Checksum,modifiedTime)
    &pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true
    Authorization: Bearer <token>
GET https://www.googleapis.com/drive/v3/files/<fileId>?alt=media&supportsAllDrives=true
```
- `nextPageToken` 이 있으면 반복.
- 401 이면 토큰을 다시 받고 1회 재시도. 403 rateLimit 이면 지수 백오프(1s, 2s, 4s).

### Google 로그인 (Google Identity Services, 토큰 모델)

```ts
const client = google.accounts.oauth2.initTokenClient({
  client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  scope: 'https://www.googleapis.com/auth/drive.readonly',
  callback: (resp) => { /* resp.access_token */ },
});
client.requestAccessToken();
```
스크립트: `https://accounts.google.com/gsi/client` (관리자 페이지에서만 로드).

### 4.1 전술 시뮬레이션 반영 — `src/sync/simulation.ts`

관리자가 시뮬레이션 화면(`/s`)에서 [반영] 을 누르면 즐겨찾기 전체를 `public/data/simulation.json` 커밋 1개로 올린다 (같은 GitHub 토큰·저장소 설정, Drive 는 쓰지 않음). 커밋 → Cloudflare 자동 배포(약 1분) → 다른 사용자 화면은 `useSimulationDoc` 이 30초마다·창으로 돌아올 때 다시 받아 새로 고침 없이 반영. 관리자 화면은 반영 즉시 반영된 상태로 보인다. 서버가 없으므로 배포 시간보다 빠른 반영은 하지 않는다 (필요하면 Cloudflare KV + Pages Functions 를 추가해야 한다).

## 5. GitHub 커밋 — `src/sync/github.ts`

Git Data API 로 여러 파일을 **커밋 1개**에 담는다.

```
1. GET  /repos/{owner}/{repo}/git/ref/heads/{branch}          → 최신 commit sha
2. GET  /repos/{owner}/{repo}/git/commits/{sha}               → base tree sha
3. POST /repos/{owner}/{repo}/git/trees
        { base_tree, tree: [
            { path: "public/data/matches/2026...json", mode: "100644", type: "blob", content: "<json>" },
            { path: "public/data/matches/old.json",     mode: "100644", type: "blob", sha: null },   // 삭제
            ... ] }
4. POST /repos/{owner}/{repo}/git/commits  { message, tree, parents: [sha] }
5. PATCH /repos/{owner}/{repo}/git/refs/heads/{branch}  { sha: newCommit }
```
- 헤더: `Authorization: Bearer <token>`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`.
- 5번에서 422(다른 커밋이 먼저 들어옴)면 1번부터 다시 한다 (최대 3회).
- 커밋 메시지: `data: sync 2026-10-21 11:40 KST (+2 ~1 -0)`.
- JSON 은 `JSON.stringify(doc)` (들여쓰기 없음)로 용량을 줄인다. 단 `index.json` 은 사람이 보기 쉽게 2칸 들여쓰기.

## 6. 보안 모델

| 위협 | 대응 |
|---|---|
| 외부인이 사이트 열람 | Cloudflare Access 가 사이트 전체(관리자 화면 포함)를 막는다. 등록된 이메일만 OTP 로 입장 |
| 미리보기 URL 로 우회 | Access 애플리케이션에 `<project>.pages.dev` 와 `*.<project>.pages.dev` 를 모두 등록 |
| 저장소 유출 | GitHub 저장소 비공개. 원본 vsm 은 저장소에 넣지 않는다 (테스트 픽스처 1개는 예외, 비공개 저장소 전제) |
| GitHub 토큰 유출 | fine-grained 토큰, **이 저장소 1개 + Contents 읽기·쓰기만**, 만료 기한 설정(예: 90일). 분석관 브라우저 localStorage 에만 저장. 코드·환경변수에 넣지 않음 |
| Google 토큰 | `drive.readonly`, 1시간 만료, 메모리에만 보관 |
| Google OAuth 클라이언트 ID | 공개되어도 되는 값 (승인된 출처로 제한). `VITE_GOOGLE_CLIENT_ID` 환경변수 |

> Cloudflare Pages 의 `/data/*.json` 은 Access 뒤에 있으므로 URL 을 알아도 로그인 없이는 받을 수 없다.

## 7. 로컬 개발

```bash
npm install
npm run dev            # http://localhost:5173
npm test               # Vitest (엔진 + 기준값)
npm run test:e2e       # Playwright
npm run build          # dist/
npm run data:fixture   # tests/fixtures/*.vsm → public/data/ 생성 (Node 스크립트, 엔진 재사용)
```
`data:fixture` 로 만든 데이터로 Drive 없이 화면을 개발한다. 이 결과는 커밋하지 않는다 (`.gitignore` 에 `public/data/` 추가는 하지 않고, 대신 스크립트가 `public/data-dev/` 에 쓰고 개발 모드에서만 그 경로를 읽게 한다).
