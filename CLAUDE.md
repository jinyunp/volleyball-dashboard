# Volleyball Dashboard — Claude Code 작업 지침

VolleyStation `.vsm` 스카우팅 파일(Google Drive)을 분석관이 업데이트 버튼으로 반영하고, 팀원이 URL + 이메일 인증(Cloudflare Access)으로 보는 대회·경기·팀·선수 대시보드. 서버 없는 정적 사이트(Vite + React + TS)를 Cloudflare Pages 로 배포한다.

## 먼저 읽을 문서
| 언제 | 문서 |
|---|---|
| 기능·우선순위 | `docs/01-product-spec.md` |
| 구조·동기화·보안 | `docs/02-architecture.md` |
| 원본 vsm 형식 | `docs/03-vsm-format.md` |
| 가공 JSON·ID 규칙 | `docs/04-data-model.md`, 타입 `reference/types.ts` |
| **지표 계산 (기준)** | `docs/05-metrics.md`, 참고 구현 `reference/reference_metrics.py` |
| 화면·테마·툴팁·경고 | `docs/06-ui-spec.md`, 프로토타입 `reference/prototype.html` |
| 개발 순서 | `docs/08-roadmap.md` |
| 배포·운영·되돌리기 | `docs/10-deployment.md` |
| 보류 사항 | `docs/09-open-questions.md` |

## 명령
```bash
npm run dev            # 개발 서버 http://localhost:5173 (public/data-dev/ 사용)
npm run data:fixture   # tests/fixtures/*.vsm → public/data-dev/
npm test               # Vitest (엔진 기준값 포함)
npm run test:e2e       # Playwright
npm run lint
npm run build          # dist/
python3 reference/reference_metrics.py tests/fixtures/46_HYUNDAI_vs_TIANJIN.vsm tests/golden/46_HYUNDAI_vs_TIANJIN.expected.json   # 기준값 재생성
```

## 반드시 지킬 것
1. **계산은 `src/engine` 에만.** 순수 함수, DOM·fetch 금지. 화면 컴포넌트에서 지표를 직접 계산하지 않는다.
2. **기준값을 맞춘다.** `tests/golden/*.expected.json` 과 다르면 엔진을 고친다. 기준값이나 지표 정의를 바꿔야 한다고 판단되면 먼저 사용자에게 이유를 설명하고, 바꿀 때는 docs/05 → 참고 구현 → 기준값 재생성 → 엔진 순서로 함께 바꾼다.
3. **문구는 모두 i18n.** JSX 에 한국어·영어 문자열을 직접 쓰지 않는다. 새 키는 `src/i18n/ko.json`, `en.json` 둘 다에 추가한다.
4. **모든 카드와 지표 열에 InfoTip.** 툴팁 문구는 `help.<key>.what / .formula / .read`.
5. **색은 토큰으로만.** `src/theme/tokens.css` 의 CSS 변수. 라이트·다크 둘 다 확인. 색만으로 의미를 전달하지 않는다(아이콘·라벨 병기). 차트 y축은 하나.
6. **비밀값 금지.** GitHub 토큰은 관리자 브라우저 localStorage 에만. 토큰을 콘솔·에러·커밋에 남기지 않는다. 빌드 환경변수는 `VITE_GOOGLE_CLIENT_ID` 하나(공개되어도 되는 값). 예외 하나: 서버 함수용 Cloudflare API 토큰 `CF_API_TOKEN` 은 Cloudflare Pages 비밀 설정에만 둔다(Access 정책 편집 권한만, docs/02 §6.1). 화면 코드로 보내지 않는다.
7. **`public/data/` 는 직접 수정하지 않는다.** 관리자 동기화만 쓴다. 개발용 데이터는 `public/data-dev/`(gitignore).
8. **보류 항목은 추정으로 구현하고 표시한다.** 포지션 매핑(`src/config/positions.ts`), 세부구역 좌표(`src/config/court.ts`), 승점 규칙(`src/config/standings.ts`)은 설정 파일 한 곳에만 둔다. `custom`/`special` 은 보존만 하고 쓰지 않는다.
9. **미확정 경기**(`MATCH_INCOMPLETE`)는 경기 화면 상단 경고 문구로 알린다.
10. 마일스톤(`docs/08`)의 완료 기준을 통과한 뒤 다음으로 넘어간다. 작업 끝에 `npm test && npm run lint && npm run build` 를 돌린다.

## 도메인 용어 빠른 참고
- 홈 `*` / 원정 `a`. 기술 S 서브, R 리시브, E 세트, A 공격, B 블로킹, D 디그, F 프리볼.
- 평가 `#` 완벽·득점, `+` 좋음, `!` 보통, `-` 나쁨, `/` 오버패스·차단당함, `=` 범실.
- 로테이션 = `setterAt`(세터 위치 P1~P6). 사이드아웃% = 상대 서브 랠리 승률, 브레이크% = 우리 서브 랠리 승률.
- 랠리 이벤트의 `lineup` 은 랠리 진행 중 상태, `score` 는 랠리 후 점수.
- 선수 키는 팀 + 등번호 (양 팀에 같은 번호가 있다).
