# Volleyball Dashboard 개발 키트

Claude Code 로 배구 분석 대시보드를 개발하기 위한 시작 자료입니다. 이 폴더를 그대로 **GitHub 비공개 저장소의 루트**에 넣고 Claude Code 를 실행하면 됩니다.

## 구성

```
CLAUDE.md                       Claude Code 가 매 세션 자동으로 읽는 작업 지침
docs/
  01-product-spec.md            기능 명세 (우선순위·수용 기준)
  02-architecture.md            Drive → 브라우저 → GitHub → Cloudflare 구조, 동기화 알고리즘, 보안
  03-vsm-format.md              VolleyStation .vsm 원본 형식과 코드표
  04-data-model.md              가공 JSON 구조, ID 규칙
  05-metrics.md                 지표 정의·분석 알고리즘 (계산 기준)
  06-ui-spec.md                 화면 배치, 테마 토큰, 툴팁, 필터, 경고 문구
  07-setup-guide.md             분석관용 설정 가이드 (Google Cloud, GitHub, Cloudflare, Access)
  08-roadmap.md                 마일스톤과 그대로 붙여넣는 Claude Code 프롬프트
  09-open-questions.md          보류 사항과 현재 기본값
  10-deployment.md              정식 배포 체크리스트, 코드·데이터 배포, 되돌리기, 운영
reference/
  reference_metrics.py          지표 참고 구현 (Python 표준 라이브러리) → 기준값 생성
  types.ts                      가공 데이터 TypeScript 타입
  i18n/ko.json, en.json         한/영 문구·툴팁 사전 (368개 키)
  prototype.html                초기 대시보드 예시 (화면 구성 참고)
  match-summary-reference.png   경기요약 visual 참고 이미지
tests/
  fixtures/46_HYUNDAI_vs_TIANJIN.vsm            테스트용 실제 경기 파일
  golden/46_HYUNDAI_vs_TIANJIN.expected.json    이 경기의 정답 지표값
```

## 시작하는 법

1. GitHub 에 **비공개** 저장소를 만들고 이 폴더 내용을 push 합니다. (테스트용 경기 파일이 들어 있으므로 공개 저장소는 안 됩니다)
2. 저장소를 내려받은 폴더에서 Claude Code 를 실행합니다.
3. `docs/08-roadmap.md` 의 **M0 프롬프트**부터 순서대로 붙여넣습니다. 마일스톤마다 완료 기준을 확인하고 다음으로 넘어갑니다.
4. M7(관리자 동기화)을 시작하기 전에 `docs/07-setup-guide.md` 1~5장을 진행해 Google 클라이언트 ID, GitHub 토큰, Cloudflare 프로젝트를 준비합니다.

## 기준값 다시 만들기

지표 정의를 바꿨을 때만 실행합니다.
```bash
python3 reference/reference_metrics.py tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json
```
