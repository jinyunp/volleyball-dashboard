# 10. 정식 배포와 운영

> 대상: 분석관(관리자)과 코드를 배포하는 사람.
> 처음 한 번 하는 계정 설정(Google Cloud, GitHub 토큰, Cloudflare Pages)은 `docs/07-setup-guide.md` 1~4장. 이 문서는 그 다음, **팀원에게 공개하기 전 점검**과 **운영 중 배포·되돌리기**를 다룬다.

## 0. 현재 상태 (2026-10-23 확인)

| 항목 | 값 / 상태 |
|---|---|
| GitHub 저장소 | `jinyunp/volleyball-dashboard` (비공개), 브랜치 `main` |
| 사이트 | `https://hyundai-volley.pages.dev` (Cloudflare Pages, `main` push 마다 자동 배포) |
| Drive 루트 폴더 | `scout` = `1nuP5VixF4Xzb-sWtRJ3u1RIChjVdg5Lx` (하위 폴더 = 대회) |
| 첫 데이터 동기화 | 2026-10-21 18:27 KST, 32경기 |
| **이메일 인증 (Cloudflare Access)** | **미설정 → 사이트와 `/data/*.json` 이 로그인 없이 열린다. 1장 1~2번을 먼저 할 것** |
| 데이터 형식 | 2026-10-26 디그 성공·페이즈·포지션 보정·팀 묶기·라운드 변경 → 배포 후 "전체 다시 만들기" 1회 필요 |

## 1. 정식 배포 순서 (팀원 공지 전 체크리스트)

순서가 중요하다. **이메일 인증을 켠 다음에 팀원에게 주소를 알린다.**
(새 프로젝트를 만들 때는 Access 를 첫 데이터 동기화보다 먼저 설정한다. 동기화 커밋이 배포되는 순간 데이터가 공개되기 때문이다.)

### 1-1. 이메일 인증 켜기

`docs/07` 5장대로 Cloudflare Zero Trust → Access → Self-hosted 애플리케이션을 만든다. 빠뜨리기 쉬운 것:

- 도메인 **2개**: `hyundai-volley.pages.dev` 와 `*.hyundai-volley.pages.dev`. 두 번째가 없으면 미리보기 주소(`<배포ID>.hyundai-volley.pages.dev`, `<브랜치>.hyundai-volley.pages.dev`)로 우회된다.
- 로그인 방법: **One-time PIN**.
- 정책 `Team` (Allow) 이메일 목록에 **분석관·관리자 본인도** 넣는다. 관리자 화면도 같은 인증 뒤에 있다.
- 세션 7일.

### 1-2. 막혔는지 확인

1. **시크릿 창**으로 `https://hyundai-volley.pages.dev` → 이메일 입력 화면이 나와야 한다.
2. 데이터 파일도 막혔는지: 시크릿 창으로 아래 주소를 열면 JSON 이 아니라 로그인 화면이어야 한다.
   - `https://hyundai-volley.pages.dev/data/index.json`
   - `https://hyundai-volley.pages.dev/data/manifest.json`
3. 명령으로 확인 (선택):
   ```bash
   curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" https://hyundai-volley.pages.dev/data/index.json
   # 302 와 https://<팀이름>.cloudflareaccess.com/... 이 나오면 정상. 200 이면 아직 공개 상태
   ```
4. 미리보기 주소 하나(Cloudflare Pages → 배포 탭의 아무 배포 주소)도 시크릿 창에서 로그인 화면이 나오는지 본다.

### 1-3. 관리자 화면 점검과 데이터 다시 만들기

1. 본인 이메일로 로그인 → `/admin`.
2. 설정(Drive 루트 폴더 ID, `jinyunp/volleyball-dashboard`, `main`, GitHub 토큰)이 저장돼 있는지. 다른 PC·브라우저면 다시 입력한다.
3. **Google 로그인** → 업데이트를 누르는 계정이 Google Cloud 의 **테스트 사용자**에 있어야 한다(없으면 `403 access_denied`).
4. **전체 다시 만들기** 1회 → 완료 후 약 1분 뒤 새로고침. 현대 6번 김명관 선수 화면 포지션 배지가 "아포짓 (기록으로 보정)" 이면 반영된 것이다.
5. 경고 목록 확인 (승패 미확정, 명단에 없는 선수 등). 원본 vsm 을 고친 뒤 업데이트하면 사라진다.

### 1-4. 화면 점검

| 화면 | 확인할 것 |
|---|---|
| 대회 | 순위표, 경기 목록 클릭 → 오른쪽 경기 요약 갱신, "경기 보기 →" 이동, 미확정 경기 안내 |
| 경기 | 대회·경기 드롭다운, 스코어보드 + 경기요약 그래프, 두 팀 로테이션·서브 맵·공격 맵·선수 박스스코어, 미확정 경고 배너 |
| 팀 | 대회 범위, 상대팀 선택 시 상대팀 섹션, 세터 배분 |
| 선수 | 포지션 배지, "기록 추가" 로 카드 추가·빼기 |
| 공통 | KO/EN, 라이트/다크, 휴대폰 화면, 필터 바꾸고 새로고침해도 유지, 다른 탭 갔다 와도 마지막 화면 유지 |

### 1-5. 팀원 등록과 안내

1. Drive 의 **`권한관리`** 시트(`사용자목록` 탭)에 이름·이메일·등록일자·구분(`관리자`/`코칭스텝`/`선수`/`외부`)을 적는다 → `/admin` → **접근 권한** 카드 → 시트 읽기 → 권한 반영 (약 1분 뒤 적용, docs/02 §6.1). 고친 내용은 `수정이력` 탭에 남긴다.
   - 반영하면 Cloudflare Access 정책 `Team` 의 이메일 목록도 자동으로 시트와 같아진다 (목록에 있는 이메일에만 PIN 이 간다).
   - 처음 한 번 설정 (docs/02 §6.1):
     1. Access 애플리케이션 → 로그인 방법: **One-time PIN 만** (Cloudflare 해제), Instant Auth 켜기.
     2. 정책 `Team` 포함 규칙: Everyone 을 지우고 **Emails** 에 고정 관리자 2명 이메일.
     3. Cloudflare → 내 프로필 → API 토큰 → 토큰 만들기 → 사용자 지정: 권한 `계정 / Access: Apps and Policies / 편집`, 계정 = 이 계정 하나.
     4. Workers & Pages → `hyundai-volley` → 설정 → 변수 및 비밀(프로덕션): `CF_API_TOKEN`(**비밀/암호화**), `CF_ACCOUNT_ID`(대시보드 주소의 계정 ID), `CF_ACCESS_POLICY_ID`(Access → 정책 → `Team` 주소 끝의 ID). 저장 후 **다시 배포**.
     5. `/admin` 권한 반영 → 카드에 "PIN 받을 사람도 맞췄습니다" 가 나오면 끝.
   - 고정 관리자 2명은 시트와 상관없이 항상 관리자다 (`src/config/access.ts`).
2. 안내문 예시:

   > 배구 분석 대시보드 주소: https://hyundai-volley.pages.dev
   > 1) 주소를 열고 등록된 이메일을 입력하세요. 2) 메일로 온 6자리 코드를 입력하세요(스팸함도 확인). 3) 7일 동안은 다시 묻지 않습니다.
   > 코드가 오지 않으면 등록되지 않은 이메일입니다. 관리자에게 알려 주세요.

## 2. 배포가 어떻게 이루어지나

```
코드 수정 push ─┐
                ├─▶ GitHub main ─▶ Cloudflare Pages 빌드 (npm run build → dist/) ─▶ 약 1분 뒤 반영
관리자 업데이트 ─┘     (데이터 커밋 data: sync …)
```

- 코드 push 와 관리자 업데이트(데이터 커밋) 모두 빌드 1회를 쓴다. 무료 한도 월 500회.
- `VITE_GOOGLE_CLIENT_ID` 는 **빌드할 때 JS 에 들어간다.** Cloudflare 환경변수를 바꾸면 반드시 다시 배포해야 반영된다(배포 탭 → 다시 시도, 또는 아무 커밋 push).
- 개발용 데이터(`public/data-dev/`)는 배포 빌드에서 자동으로 빠진다. 실제 데이터는 `public/data/` (관리자 동기화만 쓴다).

## 3. 코드 수정 배포 (개발자)

1. push 전에 모두 통과:
   ```bash
   npm test && npm run lint && npm run build && npm run test:e2e
   ```
2. `main` 에 push → 자동 배포. 먼저 확인해 보고 싶으면 다른 브랜치에 push 하면 미리보기 주소 `https://<브랜치>.hyundai-volley.pages.dev` 가 생긴다(Access `*` 규칙으로 보호). 확인 후 `main` 에 합친다.
3. push 가 거절되면 대부분 그 사이 관리자 업데이트가 데이터 커밋을 올린 경우다. 데이터 커밋은 `public/data/` 만 바꾸므로 겹치지 않는다:
   ```bash
   git pull --rebase origin main && git push origin main
   ```
4. **데이터 형식이 바뀌는 수정**(엔진 `src/engine`, `src/config/positions.ts` 판별 기준 등)은 배포 후 관리자 화면에서 **전체 다시 만들기**를 한다. 지표 정의를 바꾸는 경우는 CLAUDE.md 2번 순서(docs/05 → 참고 구현 → 기준값 → 엔진)를 먼저 따른다.

## 4. 되돌리기

| 상황 | 방법 |
|---|---|
| 방금 배포한 화면이 깨짐 | Cloudflare → Workers & Pages → `hyundai-volley` → 배포 → 이전 성공 배포의 **롤백** (즉시, 빌드 없음). 이후 코드를 고쳐 다시 push |
| 잘못된 코드 커밋 | `git revert <커밋>` → push |
| 잘못된 데이터 업데이트 | GitHub 에서 해당 `data: sync …` 커밋을 `git revert` → push. 원본 vsm 을 고친 뒤 다시 업데이트하는 편이 보통 더 간단하다 |

## 5. 운영

| 일 | 방법 |
|---|---|
| 새 경기 반영 | Drive 대회 폴더에 vsm 추가 → `/admin` → 업데이트 미리보기 → 업데이트 (`docs/07` 7장) |
| 새 대회 | Drive 루트 폴더 아래에 하위 폴더 만들기 (선택: `meta.json` 으로 영어 이름·순서) |
| 선수 이름(KO/EN)·팀 이름 고치기 | `선수정보` 시트 수정 → `/admin` 선수 정보 카드 → 시트 읽기 → 이름 반영 (docs/04) |
| 팀원 추가·삭제·권한 변경 | `권한관리` 시트 수정 → `/admin` 접근 권한 카드 → 시트 읽기 → 권한 반영 (커밋 1개, 약 1분) |
| GitHub 토큰 만료 (만든 날로부터 90일) | 같은 권한(이 저장소, Contents 읽기·쓰기)으로 새로 만들어 `/admin` 설정에 저장. 만료 전 달력에 적어 둘 것 |
| 업데이트하는 사람이 바뀜 | 그 사람의 Gmail 을 Google Cloud 테스트 사용자에 추가하고 권한관리 시트 구분을 `관리자` 로, 그 브라우저에 `/admin` 설정 입력, Drive `scout` 폴더 공유 |
| Google 클라이언트 ID 교체 | Cloudflare 환경변수 `VITE_GOOGLE_CLIENT_ID` 변경 → **다시 배포** → 로그인 오류의 `client_id` 가 새 값인지 확인 |

## 6. 문제 해결 (docs/07 8장에 더해)

| 증상 | 원인과 조치 |
|---|---|
| 시크릿 창에서 로그인 없이 사이트가 열림 | Access 미설정 또는 도메인 누락. 1-1·1-2 |
| Google 로그인 `401 deleted_client` | 배포된 사이트가 삭제된 클라이언트 ID 를 쓰고 있다. 환경변수 변경 후 **재배포**를 안 한 경우가 대부분 (2장) |
| Google 로그인 `403 access_denied` | 로그인한 계정이 테스트 사용자에 없다. 팝업에서 고른 계정을 확인 |
| 6번 김명관이 계속 "세터" 로 보임 | 2026-10-26 이전 형식 데이터. 전체 다시 만들기 |
| 파일 이름에 1R_ 을 붙였는데 라운드가 나뉘지 않음 | 업데이트를 한 번 누른다. 바뀌지 않은 경기도 파일 이름으로 라운드를 다시 읽어 채운다 (경기는 다시 받지 않음) |
| 업데이트 후에도 화면이 그대로 | Cloudflare 배포 탭에서 빌드가 끝났는지 확인 후 새로고침 |
| push 거절 (`fetch first`) | 3장 3번 |

## 7. 점검 기록

| 날짜 | 항목 | 결과 |
|---|---|---|
| 2026-10-23 | `/`, `/data/index.json`, `/data/manifest.json` 로그인 없이 접근 | 200 (공개) → **Access 설정 필요** |
| 2026-10-23 | 깊은 주소 새로고침 `/m/…`, `/t/…`, `/admin` | 200 (404 아님) |
| 2026-10-23 | `index.json` 캐시 | 앱이 `cache: no-store` 로 받음. 나머지 파일은 `?v=generatedAt` |
| 2026-10-23 | 빌드 결과물에 토큰 | 없음 (토큰 형태 문자열은 가리기 함수의 패턴과 입력 안내문뿐) |
