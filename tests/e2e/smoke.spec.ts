import { expect, test } from '@playwright/test';

// M0 완료 기준: 언어·테마 토글이 새로고침 후에도 유지 / OS 다크 모드에서 처음 열면 다크.

test('OS 다크 모드면 처음부터 다크', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'dark' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await context.close();
});

test('테마 토글이 새로고침 후에도 유지', async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: 'light' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByTestId('theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await context.close();
});

test('언어 토글이 새로고침 후에도 유지', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/c');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
  await expect(page.getByRole('link', { name: '대회' })).toBeVisible();
  await page.getByRole('button', { name: 'EN' }).click();
  await expect(page.getByRole('link', { name: 'Competition' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Competition' })).toBeVisible();
  await context.close();
});

test('라우트 5개가 열린다', async ({ page }) => {
  for (const path of ['/c', '/m', '/t', '/p', '/admin']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
  }
});

// M2 완료 기준: data:fixture 결과로 헤더에 마지막 업데이트 시각 표시, `/` 는 대회 화면으로 이동
test('헤더에 마지막 업데이트 시각, / 는 대회로 이동', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page).toHaveURL(/\/c\/c_[0-9a-f]{10}$/);
  await expect(page.getByTestId('last-updated')).toHaveText(
    /^마지막 업데이트 \d{2}\. \d{2}\. \d{2}:\d{2}$/,
  );
  await context.close();
});

// M3 완료 기준: 필터를 바꾸면 URL 이 바뀌고, URL 을 붙여넣으면 같은 필터가 복원된다
test('필터 ↔ URL 동기화', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/dev/components');
  const bar = page.getByRole('search');
  await bar.getByRole('button', { name: '2세트' }).click();
  await bar.getByRole('button', { name: 'P3' }).click();
  await bar.getByRole('button', { name: '사이드아웃' }).click();
  await bar.getByLabel('점수 상황').selectOption('after20');
  await expect(page).toHaveURL(/[?&]set=2(&|$)/);
  await expect(page).toHaveURL(/rot=3/);
  await expect(page).toHaveURL(/phase=sideout/);
  await expect(page).toHaveURL(/score=after20/);
  const url = page.url();

  // 새 창에 붙여넣기 → 같은 필터
  const other = await context.newPage();
  await other.goto(url);
  const bar2 = other.getByRole('search');
  await expect(bar2.getByRole('button', { name: '2세트' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar2.getByRole('button', { name: 'P3' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar2.getByRole('button', { name: '사이드아웃' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(bar2.getByLabel('점수 상황')).toHaveValue('after20');

  // 초기화 → 쿼리 제거
  await bar2.getByRole('button', { name: '초기화' }).click();
  await expect(other).toHaveURL(/\/dev\/components$/);
  await context.close();
});

test('InfoTip: 키보드 포커스로 열리고 Esc 로 닫힌다, 빈 줄은 생략', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/dev/components');
  const card = page.locator('section', {
    has: page.getByRole('heading', { name: '로테이션 분석' }),
  });
  const btn = card.getByRole('button', { name: '설명 보기' }).first();
  await btn.focus();
  const tip = page.getByRole('tooltip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('무엇');
  await expect(tip).toContainText('계산');
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  // help.reception.perfectPct.read 는 빈 문자열 → "읽는 법" 줄 없음
  await page.locator('th', { hasText: '리시브 완벽%' }).getByRole('button').click();
  await expect(page.getByRole('tooltip')).toContainText('무엇');
  await expect(page.getByRole('tooltip')).not.toContainText('읽는 법');
  await context.close();
});

// M4 경기 화면 (픽스처 경기). 수치는 tests/golden 기준값
const FIXTURE_MATCH = '/m/20261009-HYUN26-TJ';

test('경기 화면: 전체득점 87·89, 미확정 경고, 기준값 수치', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByTestId('total-home')).toHaveText('87');
  await expect(page.getByTestId('total-away')).toHaveText('89');
  await expect(page.getByTestId('sets-won')).toHaveText('2:2');
  await expect(page.getByRole('status').first()).toContainText('4세트(2:2)');

  // 팀 비교 박스스코어 홈 행: 서브 효율 -6.9, 공격 성공률 45.4, 공격 효율 20.6
  const box = page.locator('section', {
    has: page.getByRole('heading', { name: '팀 비교 박스스코어' }),
  });
  const home = box.getByRole('row', { name: /HYUNDAI/ });
  await expect(home).toContainText('-6.9');
  await expect(home).toContainText('45.4');
  await expect(home).toContainText('20.6');
  // 홈 사이드아웃 최약 로테이션 P3 60.0% (9/15)
  await expect(page.getByTestId('weakest-rotation')).toContainText('P3 (60.0%, 9/15)');
  await context.close();
});

test('경기 화면: 언어 전환 시 카드 제목이 영어로', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByRole('heading', { name: '득점 흐름' })).toBeVisible();
  await page.getByRole('button', { name: 'EN' }).click();
  for (const title of [
    'Score flow',
    'Team box score',
    'Rotation analysis',
    'Serve map',
    'Attack direction map',
    'Player box score',
    'Point sources',
    'Scoreboard',
  ]) {
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  }
  await context.close();
});

test('경기 화면: 필터·분석 팀이 URL 에 남고 카드에 반영', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(`${FIXTURE_MATCH}?set=1&team=away`);
  await expect(page.getByRole('button', { name: 'TIANJIN' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('필터 적용됨').first()).toBeVisible();
  // 1세트만: 전체득점(필터 무관)은 그대로, 득점 원천 합계는 1세트 점수
  await expect(page.getByTestId('total-home')).toHaveText('87');
  const ps = page.locator('section', { has: page.getByRole('heading', { name: '득점 원천' }) });
  await expect(ps).toContainText('전체득점 18');
  await expect(ps).toContainText('전체득점 25');
  await context.close();
});

test('경기 화면: /m 은 최근 경기로, 375px 에서 가로 스크롤 없음', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 800 } });
  const page = await context.newPage();
  await page.goto('/m');
  await expect(page).toHaveURL(/\/m\/\d{8}-/);
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByTestId('total-home')).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await context.close();
});

// M5 대회 화면: CompetitionDoc 만 사용, 경기 목록 클릭 → 요약 갱신 → 경기 화면 이동
test('대회 화면: 목록 클릭 → 요약 갱신 → 경기 화면, MatchDoc 요청 없음', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  const matchRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/matches/')) matchRequests.push(r.url());
  });
  await page.goto('/c');
  await expect(page).toHaveURL(/\/c\/c_[0-9a-f]{10}$/);
  await expect(page.getByRole('heading', { name: '경기 요약' })).toBeVisible();

  // Fixture Cup 으로 바꾸면 요약 = 기준값 87:89
  await page.getByLabel('대회').selectOption({ label: 'Fixture Cup' });
  await expect(page.getByTestId('summary-total-home')).toHaveText('87');
  await expect(page.getByTestId('summary-total-away')).toHaveText('89');
  await expect(page.getByText('승패 미확정 경기 1건은 승패·승점에서 제외했습니다.')).toBeVisible();

  // 2026 Friendlymatch: 다른 경기 행 클릭 → 요약 갱신
  await page.getByLabel('대회').selectOption({ label: '2026 Friendlymatch' });
  const row = page.getByTestId('match-row-20261012-HYUN26-UHY');
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
  const summary = page.locator('section', {
    has: page.getByRole('heading', { name: '경기 요약' }),
  });
  await expect(summary).toContainText('HYUNDAI vs HANYANG UNIV.');
  // 51번 경기 세트 점수 합: 100 : 84
  await expect(page.getByTestId('summary-total-home')).toHaveText('100');
  await expect(page.getByTestId('summary-total-away')).toHaveText('84');
  expect(matchRequests).toEqual([]);

  // 경기 보기 → 경기 화면
  await summary.getByRole('link', { name: '경기 보기 →' }).click();
  await expect(page).toHaveURL(/\/m\/20261012-HYUN26-UHY$/);
  await expect(page.getByTestId('total-home')).toHaveText('100');
  await context.close();
});

test('대회 화면: 순위표 정렬·리더보드 필터, 375px 가로 스크롤 없음', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 375, height: 800 },
  });
  const page = await context.newPage();
  await page.goto('/c');
  await expect(page.getByRole('heading', { name: 'Standings' })).toBeVisible();
  // 승점 열 정렬
  const standings = page.locator('section', {
    has: page.getByRole('heading', { name: 'Standings' }),
  });
  await standings.getByRole('button', { name: 'Pts' }).click();
  await expect(standings.locator('th[aria-sort="descending"]')).toContainText('Pts');
  // 리더보드: 공격 성공률 → 최소 시도 기본 20
  const lb = page.locator('section', {
    has: page.getByRole('heading', { name: 'Player leaderboard' }),
  });
  await lb.getByRole('button', { name: 'Kill %' }).click();
  await expect(lb.getByLabel('Min. attempts')).toHaveValue('20');
  const attempts = await lb
    .getByTestId('leaderboard')
    .locator('tbody tr td:last-child')
    .allInnerTexts();
  expect(attempts.length).toBeGreaterThan(0);
  expect(attempts.every((a) => Number(a) >= 20)).toBe(true);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await context.close();
});

// M6 팀·선수 화면. Fixture Cup 범위 = 픽스처 경기 1개 → 기준값과 비교
test('팀 화면: 세터 배분 all = F55 B23 C14 P6 S2, 예측 불가 지수', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/t/HYUN26');
  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  await expect(page).toHaveURL(/[?&]c=c_[0-9a-f]{10}/);
  const all = page.getByTestId('setter-table').first().locator('tr[data-context="all"] td');
  await expect(all).toHaveText(['55', '23', '14', '6', '2']);
  const good = page.getByTestId('setter-table').first().locator('tr[data-context="recGood"] td');
  await expect(good).toHaveText(['12', '8', '7', '1', '2']);
  await expect(page.getByTestId('unpredictability')).toContainText('73.9');
  // KPI: 홈 사이드아웃 68.5%
  await expect(page.getByText('61/89')).toBeVisible();
  for (const title of [
    'KPI 추이',
    '페이즈 비교',
    '세터 배분',
    '로테이션별 세터 배분',
    '리시버별 리시브',
    '리시브 구역',
  ]) {
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
  }
  await context.close();
});

test('선수 화면: #16 블로커 수별 = 기준값, 포지션(추정) 배지와 뷰 전환', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/p/HYUN26%3ALLM-90');
  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  await expect(page.getByTestId('position-badge')).toHaveText('아웃사이드 히터 (추정)');
  const blockers = page.locator('section', {
    has: page.getByRole('heading', { name: '블로커 수별 공격' }),
  });
  const row = (label: string) => blockers.getByRole('row', { name: new RegExp(`^${label}`) });
  // 기준값 attackByBlockers.home.16: 0명 2회 100%, 1명 6회 83.3%, 2명 9회 66.7%, 3명+ 7회 71.4%
  await expect(row('블로커 0명')).toContainText('100.0');
  await expect(row('블로커 1명')).toContainText('83.3');
  await expect(row('블로커 2명')).toContainText('66.7');
  await expect(row('블로커 3명 이상')).toContainText('71.4');
  await expect(row('블로커 3명 이상')).toContainText('7');
  // 득점 19 (기준값)
  await expect(page.locator('div', { hasText: /^득점/ }).first()).toBeVisible();
  // 다른 포지션 뷰 (세터)
  await page.getByLabel('포지션 뷰').selectOption('S');
  await expect(page).toHaveURL(/view=S/);
  await expect(page.getByRole('heading', { name: '리시브 질에 따른 선택' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '세터 콜 사용' })).toBeVisible();
  await context.close();
});

// M7 관리자 화면: 토큰은 저장 후 다시 보이지 않는다, Google 스크립트는 /admin 에서만
test('관리자: 설정 저장, 토큰 마스킹, GIS 는 /admin 에서만', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  const gis: string[] = [];
  await page.route('https://accounts.google.com/gsi/client', (route) => {
    gis.push(page.url());
    return route.fulfill({ status: 200, contentType: 'text/javascript', body: '' });
  });

  await page.goto('/c');
  await expect(page.getByRole('heading', { name: '경기 요약' })).toBeVisible();
  expect(await page.locator('script[src*="accounts.google.com/gsi"]').count()).toBe(0);

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '데이터 관리' })).toBeVisible();
  await expect.poll(() => page.locator('script[src*="accounts.google.com/gsi"]').count()).toBe(1);
  // 메뉴에는 관리자 링크가 없다
  await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(4);

  const TOKEN = 'github_pat_E2E_SHOULD_NOT_APPEAR_123456';
  await page
    .getByLabel('Drive 루트 폴더 ID')
    .fill(
      'https://drive.google.com/drive/folders/1nuP5VixF4Xzb-sWtRJ3u1RIChjVdg5Lx?usp=drive_link',
    );
  await page.getByLabel('GitHub 저장소 (owner/repo)').fill('owner/repo');
  await page.getByLabel('GitHub 토큰').fill(TOKEN);
  await page.getByRole('button', { name: '저장' }).click();

  await expect(page.getByLabel('GitHub 토큰')).toHaveValue('');
  await expect(page.getByTestId('token-state')).toContainText('저장됨');
  // 폴더 주소를 넣어도 ID 만 저장
  await expect(page.getByLabel('Drive 루트 폴더 ID')).toHaveValue(
    '1nuP5VixF4Xzb-sWtRJ3u1RIChjVdg5Lx',
  );

  await page.reload();
  await expect(page.getByTestId('token-state')).toContainText('저장됨');
  expect(await page.content()).not.toContain(TOKEN);
  // Google 로그인 전에는 업데이트 버튼이 꺼져 있다
  await expect(page.getByRole('button', { name: '업데이트 미리보기' })).toBeDisabled();

  await page.getByRole('button', { name: '토큰 지우기' }).click();
  await expect(page.getByTestId('token-state')).toContainText('저장된 토큰 없음');
  await context.close();
});
