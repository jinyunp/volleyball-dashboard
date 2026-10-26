# 07. 설정 가이드 (분석관용, 처음 한 번)

> 걸리는 시간: 약 30~40분. 순서대로 진행한다. 화면 메뉴 이름은 서비스 업데이트로 조금 다를 수 있다.
> 준비물: 분석관 Google 계정(Drive), GitHub 계정, Cloudflare 계정(무료).

## 0. 미리 정할 이름

| 항목 | 예 | 메모 |
|---|---|---|
| Cloudflare Pages 프로젝트 이름 | `hyundai-volley` | 사이트 주소가 `https://hyundai-volley.pages.dev` 가 된다 |
| GitHub 저장소 | `jinyoon/volleyball-dashboard` | **비공개** |
| Drive 루트 폴더 | `VolleyballDashboard` | |

아래에서 `<project>` 는 Pages 프로젝트 이름이다.

## 1. Google Drive 폴더

1. Drive 에 루트 폴더 `VolleyballDashboard` 를 만든다.
2. 그 안에 **대회마다 하위 폴더**를 만든다. 폴더 이름이 화면의 대회 이름이 된다. (예: `2026 KOVO컵`, `2026-27 V리그`)
3. 각 대회 폴더에 `.vsm` 파일을 넣는다. 하위 폴더 안의 하위 폴더는 읽지 않는다.
4. (선택) 대회 폴더에 `meta.json` 을 넣으면 영어 이름·정렬 순서를 정할 수 있다.
   ```json
   { "nameEn": "2026 KOVO Cup", "order": 1, "season": "2026" }
   ```
5. 루트 폴더를 열고 주소창의 `https://drive.google.com/drive/folders/` **뒤 문자열**을 복사해 둔다 → **Drive 루트 폴더 ID**.

## 2. Google Cloud (Drive 읽기 권한)

1. https://console.cloud.google.com 접속 → 상단 프로젝트 선택 → **새 프로젝트** (`volleyball-dashboard`).
2. **API 및 서비스 → 라이브러리** → `Google Drive API` 검색 → **사용**.
3. **Google 인증 플랫폼**(예전 이름: OAuth 동의 화면)
   - 브랜딩: 앱 이름 `Volleyball Dashboard`, 사용자 지원 이메일 = 분석관 이메일.
   - 대상(Audience): **외부(External)**, 게시 상태 **테스트**. **테스트 사용자**에 분석관 Gmail 1개 추가.
   - 데이터 액세스(범위): `.../auth/drive.readonly` 추가.
4. **클라이언트 → 클라이언트 만들기**
   - 애플리케이션 유형: **웹 애플리케이션**
   - 승인된 JavaScript 원본: `http://localhost:5173`, `https://<project>.pages.dev`
   - 리디렉션 URI 는 비워 둔다 (팝업 방식).
5. 생성된 **클라이언트 ID** (`xxxx.apps.googleusercontent.com`) 를 복사 → 4장에서 환경변수로 넣는다.

> 테스트 상태라 로그인 때 "Google에서 확인하지 않은 앱" 경고가 뜬다. 분석관 본인 앱이므로 **고급 → 계속**을 누르면 된다. 로그인은 분석관 1명만 하므로 앱 검증 신청은 필요 없다.

## 3. GitHub

1. **비공개(Private)** 저장소를 만든다.
2. 이 키트의 파일을 저장소 루트에 넣고 push 한다 (Claude Code 로 개발을 시작하면 이 위에 코드가 쌓인다).
3. 업데이트 버튼용 토큰 만들기: GitHub → Settings → Developer settings → **Personal access tokens → Fine-grained tokens → Generate new token**
   - Repository access: **Only select repositories** → 이 저장소 1개
   - Permissions → Repository → **Contents: Read and write** (Metadata: Read 는 자동)
   - Expiration: 90일 (만료 전에 다시 만들어 관리자 화면에 넣는다)
4. 토큰(`github_pat_...`)은 한 번만 보인다. 7장에서 관리자 화면에 붙여넣는다. **어디에도 저장하거나 커밋하지 않는다.**

## 4. Cloudflare Pages (배포)

1. https://dash.cloudflare.com → **Workers & Pages → 만들기 → Pages → Git에 연결**.
   (화면이 Workers 생성으로 시작하면 Pages 탭을 고른다.)
2. GitHub 연결을 허용하고 **이 저장소만** 접근 허용 → 저장소 선택.
3. 빌드 설정
   - 프로젝트 이름: `<project>`
   - 프로덕션 브랜치: `main`
   - 프레임워크 프리셋: `React (Vite)` 또는 없음
   - 빌드 명령: `npm run build`, 출력 디렉터리: `dist`
   - 환경 변수: `VITE_GOOGLE_CLIENT_ID` = 2장의 클라이언트 ID, `NODE_VERSION` = `20`
4. **저장 및 배포** → 1~2분 뒤 `https://<project>.pages.dev` 가 열리면 성공.
5. 무료 플랜 한도: 월 빌드 500회, 동시 빌드 1개. 업데이트 1회 = 빌드 1회.

## 5. Cloudflare Access (팀원 이메일 인증)

> **7장 첫 업데이트보다 먼저** 설정한다. 데이터 커밋이 배포되는 순간 `/data/*.json` 이 공개되기 때문이다. 공개 전 점검은 `docs/10-deployment.md` 1장.

1. Cloudflare 대시보드 → **Zero Trust** → 처음이면 팀 이름을 정하고 **Free** 플랜 선택 (50명까지).
2. **설정 → 인증 → 로그인 방법**에 **One-time PIN** 이 있는지 확인 (없으면 추가).
3. **Access → 애플리케이션 → 추가 → Self-hosted**
   - 애플리케이션 이름: `Volleyball Dashboard`
   - 도메인(퍼블릭 호스트 이름) 2개 등록
     - 하위 도메인 비움, 도메인 `<project>.pages.dev` (실서비스 주소)
     - 하위 도메인 `*`, 도메인 `<project>.pages.dev` (미리보기 주소)
   - 세션 기간: 7일 (팀원이 일주일에 한 번 코드 입력)
4. 정책: 이름 `Team`, 동작 **Allow**, 포함 규칙 **Emails** → 팀원 이메일을 모두 입력 (분석관 포함).
   - 팀원이 모두 같은 회사 도메인이면 **Emails ending in** `@회사.com` 하나로 대신할 수 있다.
5. 저장 후 **시크릿 창**으로 `https://<project>.pages.dev` 접속 → 이메일 입력 화면이 나오면 성공.
   - 등록하지 않은 이메일은 오류 없이 코드가 오지 않는다 (정상 동작).
   - 코드가 안 오면 스팸·프로모션함 확인.

## 6. 팀원 추가·삭제

Zero Trust → Access → 애플리케이션 → `Volleyball Dashboard` → 정책 `Team` → 이메일 목록 수정. 코드 배포는 필요 없다.

## 7. 첫 업데이트 (관리자 화면)

1. `https://<project>.pages.dev/admin` 접속 (Access 로그인).
2. 설정에 입력: Drive 루트 폴더 ID, 저장소 `owner/repo`, 브랜치 `main`, GitHub 토큰 → 저장.
3. **Google 로그인** → 분석관 계정 선택 → (경고 시 고급 → 계속) → Drive 읽기 허용.
4. **업데이트 미리보기** → 추가될 파일 목록 확인.
5. **업데이트** → "완료되었습니다" 와 커밋 링크가 나오면 1분 뒤 대시보드 새로고침.

이후에는 Drive 폴더에 vsm 을 넣고 4~5번만 반복한다. 다른 PC 에서 업데이트하려면 그 브라우저에 2번 설정을 다시 입력한다.

## 8. 문제 해결

| 증상 | 확인할 것 |
|---|---|
| Google 로그인 팝업에 `origin_mismatch` | 2-4 의 승인된 JavaScript 원본에 지금 주소가 정확히 있는지 (끝에 `/` 없음) |
| `access_denied` | 테스트 사용자에 로그인한 계정이 있는지 |
| `deleted_client` | 클라이언트 ID 를 바꾼 뒤 Cloudflare 에서 다시 배포했는지 (환경변수는 빌드 때 들어간다) |
| 업데이트 미리보기에 대회가 0개 | 루트 폴더 ID 가 맞는지, 대회 폴더가 루트 **바로 아래**에 있는지 |
| GitHub 저장 단계에서 401/403 | 토큰 만료·권한(Contents 쓰기)·저장소 선택 확인 |
| 업데이트 후 화면이 그대로 | Cloudflare Pages → 배포 탭에서 빌드가 끝났는지 (보통 1분), 새로고침 |
| 팀원이 코드를 못 받음 | Access 정책 이메일 목록, 스팸함 |
| 월 빌드 한도 근접 | 개발 중 잦은 push 를 미리보기 브랜치로 모으기 |
