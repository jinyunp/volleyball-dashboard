import { expect, test, type Page } from '@playwright/test';
import { FakeRepo } from '../unit/sync/fakeServer';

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
  // 로테이션 버튼 순서 P1 → P6 → P5 → P4 → P3 → P2
  await expect(bar.getByRole('button', { name: /^P\d$/ })).toHaveText([
    'P1',
    'P6',
    'P5',
    'P4',
    'P3',
    'P2',
  ]);
  await bar.getByRole('button', { name: '브레이크 포인트' }).click();
  await bar.getByLabel('점수 상황').selectOption('after20');
  await expect(page).toHaveURL(/[?&]set=2(&|$)/);
  await expect(page).toHaveURL(/rot=3/);
  await expect(page).toHaveURL(/phase=breakpoint/);
  await expect(page).toHaveURL(/score=after20/);
  const url = page.url();

  // 새 창에 붙여넣기 → 같은 필터
  const other = await context.newPage();
  await other.goto(url);
  const bar2 = other.getByRole('search');
  await expect(bar2.getByRole('button', { name: '2세트' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar2.getByRole('button', { name: 'P3' })).toHaveAttribute('aria-pressed', 'true');
  await expect(bar2.getByRole('button', { name: '브레이크 포인트' })).toHaveAttribute(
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

test('경기 화면: 전체득점 87·89, 경기요약 그래프, 미확정 경고, 기준값 수치 (두 팀)', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByTestId('total-home')).toHaveText('87');
  await expect(page.getByTestId('total-away')).toHaveText('89');
  await expect(page.getByTestId('sets-won')).toHaveText('2:2');
  await expect(page.getByRole('status').first()).toContainText('4세트(2:2)');
  // 스코어보드 안 경기요약 양쪽 그래프 (대회 탭에서 옮겨 옴)
  await expect(page.getByTestId('summary-total-home')).toHaveText('87');
  await expect(page.getByTestId('summary-total-away')).toHaveText('89');

  // 팀 비교 박스스코어 홈 행: 서브 효율 -6.9, 공격 성공률 45.4, 공격 효율 20.6
  const box = page.locator('section', {
    has: page.getByRole('heading', { name: '팀 비교 박스스코어' }),
  });
  const home = box.getByRole('row', { name: /현대캐피탈/ });
  await expect(home).toContainText('-6.9');
  await expect(home).toContainText('45.4');
  await expect(home).toContainText('20.6');
  // 로테이션: 두 팀 모두 (홈 최약 P3 60.0% (9/15))
  await expect(page.getByTestId('weakest-rotation-home')).toContainText('P3 (60.0%, 9/15)');
  await expect(page.getByTestId('weakest-rotation-away')).toBeVisible();
  // 선수 박스스코어도 두 팀. 한국어 화면: 국내 팀 선수는 국문, 해외 팀 선수는 영문 그대로
  await expect(page.getByTestId('player-box-home')).toContainText('레오');
  await expect(page.getByTestId('player-box-home')).not.toContainText('Leyva Leonardo');
  await expect(page.getByTestId('player-box-away')).toContainText('Lin Junnan');
  await context.close();
});

test('경기 화면: 언어 전환 시 카드 제목이 영어로', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByRole('heading', { name: '득점 흐름' })).toBeVisible();
  // 한국어 화면: 팀 이름은 국문 (src/config/teamNames.ts)
  await expect(page.getByTestId('total-home').locator('xpath=ancestor::div[1]')).toContainText(
    '현대캐피탈',
  );
  await page.getByRole('button', { name: 'EN', exact: true }).click();
  // 영어 화면: 원래 팀·선수 이름
  await expect(page.getByTestId('player-box-home')).toContainText('Leyva Leonardo');
  await expect(page.getByTestId('total-home').locator('xpath=ancestor::div[1]')).toContainText(
    'HYUNDAI',
  );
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

test('경기 화면: 필터가 URL 에 남고 두 팀 카드에 반영, 코트 결과 선택', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(`${FIXTURE_MATCH}?set=1`);
  await expect(page.getByText('필터 적용됨').first()).toBeVisible();
  // 1세트만: 전체득점(필터 무관)은 그대로, 득점 원천 합계는 1세트 점수
  await expect(page.getByTestId('total-home')).toHaveText('87');
  const ps = page.locator('section', { has: page.getByRole('heading', { name: '득점 원천' }) });
  await expect(ps).toContainText('전체득점 18');
  await expect(ps).toContainText('전체득점 25');

  // 서브 맵: 결과(득점·범실·연결) 버튼으로 켜고 끈다
  const serve = page.locator('section', { has: page.getByRole('heading', { name: '서브 맵' }) });
  const err = serve.getByRole('button', { name: /^범실/ }).first();
  await expect(err).toHaveAttribute('aria-pressed', 'true');
  await err.click();
  await expect(err).toHaveAttribute('aria-pressed', 'false');
  await context.close();
});

test('경기 화면: 세로 탭 대회 → 라운드 → 경기로 이동', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  await page.goto(FIXTURE_MATCH);
  const nav = page.getByRole('navigation', { name: '대회 · 라운드 · 경기' });
  // 보고 있는 경기는 펼쳐져 있고 표시된다
  await expect(nav.getByTestId('nav-match-20261009-HYUN26-TJ')).toHaveAttribute(
    'aria-current',
    'page',
  );
  // 다른 대회를 펼쳐 경기로 이동
  await nav.getByRole('button', { name: /2026 Friendlymatch/ }).click();
  await nav.getByTestId('nav-match-20261012-HYUN26-UHY').click();
  await expect(page).toHaveURL(/\/m\/20261012-HYUN26-UHY/);
  await expect(page.getByTestId('total-home')).toHaveText('100');
  // 라운드가 있는 대회: 대회 → 라운드 → 경기 (tests/golden/*R_*.vsm 은 gitignore 라 있을 때만)
  const comp = nav.getByRole('button', { name: /Round League/ });
  if (await comp.count()) {
    await comp.click();
    await expect(nav.getByRole('button', { name: /^▸?\s*1라운드/ })).toBeVisible();
    await nav.getByRole('button', { name: /3라운드/ }).click();
    await nav.locator('[data-testid^="nav-match-"]', { hasText: 'KB' }).first().click();
    await expect(page).toHaveURL(/\/m\/\d{8}-/);
  }
  await expect(page.getByRole('combobox', { name: '대회', exact: true })).toHaveCount(0);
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

// 대회 화면: 순위표 → [경기 목록 | 경기 요약] 나란히. 대회 화면은 MatchDoc 을 받지 않는다
test('대회 화면: 순위표 다음 목록·요약 나란히, 행 클릭 → 요약 갱신 → 경기 화면', async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  const matchRequests: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/matches/')) matchRequests.push(r.url());
  });
  await page.goto('/c');
  await expect(page).toHaveURL(/\/c\/c_[0-9a-f]{10}$/);
  const titles = page.locator('main section h3');
  await expect(titles.nth(0)).toHaveText('순위표');
  await expect(titles.nth(1)).toHaveText('경기 목록');
  await expect(titles.nth(2)).toHaveText('경기 요약');
  // PC 에서는 목록이 왼쪽, 요약이 오른쪽 (같은 줄)
  const list = page.locator('section', { has: page.getByRole('heading', { name: '경기 목록' }) });
  const summary = page.locator('section', {
    has: page.getByRole('heading', { name: '경기 요약' }),
  });
  const [lb, sb] = [await list.boundingBox(), await summary.boundingBox()];
  expect(lb!.x).toBeLessThan(sb!.x);
  expect(Math.abs(lb!.y - sb!.y)).toBeLessThan(2);

  // Fixture Cup 으로 바꾸면 요약 = 기준값 87:89
  await page.getByLabel('대회').selectOption({ label: 'Fixture Cup' });
  await expect(page.getByTestId('summary-total-home')).toHaveText('87');
  await expect(page.getByTestId('summary-total-away')).toHaveText('89');
  await expect(page.getByText('승패 미확정 경기 1건은 승패·승점에서 제외했습니다.')).toBeVisible();

  // 2026 Friendlymatch: 다른 경기 행 클릭 → 요약 갱신 (이동하지 않음)
  await page.getByLabel('대회').selectOption({ label: '2026 Friendlymatch' });
  const row = page.getByTestId('match-row-20261012-HYUN26-UHY');
  await row.click();
  await expect(row).toHaveAttribute('aria-current', 'true');
  await expect(summary).toContainText('현대캐피탈 vs 한양대');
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

// 팀·선수 화면. Fixture Cup 범위 = 픽스처 경기 1개 → 기준값과 비교
test('팀 화면: 대회 범위 → 팀, 요약, 왼쪽 메뉴, 라인업 필터, 상대팀 탭', async ({ browser }) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/t/HYUN26');
  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  await expect(page).toHaveURL(/[?&]c=c_[0-9a-f]{10}/);
  const team = page.getByTestId('team-section');
  // 대회 범위를 먼저 고르면 팀 목록은 그 대회 팀만 (한국어 화면은 국문 팀 이름, 가나다순)
  await expect(page.getByRole('combobox', { name: /^팀/ }).locator('option')).toHaveText([
    '톈진',
    '현대캐피탈',
  ]);
  // 대표 선발 라인업: 4세트 중 2세트 (세터 #20, 아포짓 #6)
  const court = team.getByTestId('lineup-court');
  await expect(court).toContainText('50.0%');
  await expect(court).toContainText('#20');
  await expect(court).toContainText('#6');
  // 한국어 화면: 국문 이름. MB 쌍 세부 목록은 토글로 펼친다 (기본 접힘)
  await expect(court).toContainText('이준협');
  const lineup = page.getByRole('region', { name: '대표 선발 라인업' });
  const firstToggle = lineup.getByRole('button', { name: /MB 쌍 \d+개 보기/ }).first();
  await expect(firstToggle).toHaveAttribute('aria-expanded', 'false');
  const mbRows = await lineup.locator('tbody tr').count();
  await firstToggle.click();
  await expect(lineup.getByRole('button', { name: 'MB 쌍 숨기기' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(await lineup.locator('tbody tr').count()).toBeGreaterThan(mbRows);
  await expect(team.getByText('61/89', { exact: true })).toBeVisible(); // 사이드아웃 68.5%
  // 요약: 최근 경기 그래프 (픽스처 경기는 2:2 미확정, 상대팀 이름), 다른 카드는 메뉴를 눌러야 보인다
  await expect(team.getByTestId('recent-results').locator('li')).toHaveCount(1);
  await expect(team.getByTestId('recent-results').locator('li')).toContainText('톈진');
  await expect(team.getByTestId('phase-table')).toHaveCount(0);
  const menu = page.getByRole('navigation', { name: '팀 화면 메뉴' });
  const noOverflow = async () => {
    await page.setViewportSize({ width: 375, height: 800 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(375);
    await page.setViewportSize({ width: 1280, height: 800 });
  };
  await noOverflow();
  for (const [name, view] of [
    ['최근 기록 추이', 'trend'],
    ['리시브 효율', 'reception'],
    ['로테이션별 SO%/BP%', 'rotation'],
  ] as const) {
    await menu.getByRole('button', { name }).click();
    await expect(page).toHaveURL(new RegExp(`[?&]view=${view}`));
    await expect(team.getByRole('heading', { name, exact: true })).toBeVisible();
    await expect(team.getByTestId('recent-results')).toHaveCount(0);
  }
  // 로테이션별 SO%/BP%: 전체 → P1 → P6 → P5 → P4 → P3 → P2
  const phase = team.getByTestId('phase-table').locator('tbody tr');
  await expect(phase.locator('th')).toHaveText(['전체', 'P1', 'P6', 'P5', 'P4', 'P3', 'P2']);
  await expect(phase.first()).toContainText('68.5 (61/89)');
  await menu.getByRole('button', { name: '오더' }).click();
  await expect(team.getByRole('heading', { name: '오더', exact: true })).toBeVisible();
  // 라인업시트: 경기 1개, 두 팀 줄, S/R 표기. 한 세트에 이긴 팀은 하나
  const sheet = team.getByTestId('order-sheet');
  await expect(sheet.locator('table:not([data-empty])')).toHaveCount(1);
  await expect(sheet.locator('tbody th')).toHaveText(['현대캐피탈', '톈진']);
  await expect(sheet.locator('td[data-set="1"]')).toHaveText([/^[SR][1-6]/, /^[SR][1-6]/]);
  await expect(sheet.locator('td[data-set="1"][data-won="true"]')).toHaveCount(1);
  await noOverflow();
  await menu.getByRole('button', { name: '요약' }).click();

  // 선발 라인업 필터: 2세트짜리 조합 → 2세트만 집계, 초기화하면 4세트
  const lineupSelect = page.getByRole('combobox', { name: '선발 라인업' });
  await lineupSelect.selectOption({ index: 1 });
  await expect(page).toHaveURL(/[?&]lineup=/);
  await expect(team.getByText('1경기 · 2세트')).toBeVisible();
  await expect(team.getByText('61/89', { exact: true })).toHaveCount(0);

  // 상대팀 탭: 상대를 고르기 전에는 고르라고 안내, 고르면 상대팀 기록 (우리팀 라인업 필터는 적용 안 함)
  await page.getByRole('button', { name: '상대팀', exact: true }).click();
  await expect(page).toHaveURL(/[?&]side=opp/);
  await page.getByRole('button', { name: '톈진', exact: true }).click();
  const opp = page.getByTestId('opponent-section');
  await expect(opp.getByText('1경기 · 4세트')).toBeVisible();
  await expect(page.getByTestId('team-section')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '상대팀: 톈진' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(lineupSelect).toHaveValue('');

  // 우리팀으로 돌아오면 고른 라인업이 그대로, 초기화하면 전체
  await page.getByRole('button', { name: /^우리팀/ }).click();
  await expect(team.getByText('1경기 · 2세트')).toBeVisible();
  await page.getByRole('button', { name: '초기화' }).click();
  await expect(team.getByText('1경기 · 4세트')).toBeVisible();
  await context.close();
});

test('선수 화면: 대회 범위 → 팀 → 선수 순, 목록은 그 범위에 나온 팀·선수만', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/p/HYUN26%3ALLM-90');
  // 선택 상자 순서: 대회 범위 → 팀 → 선수
  await expect(page.getByRole('combobox', { name: /^선수/ })).toBeVisible();
  const labels = await page
    .getByRole('combobox')
    .evaluateAll((els) =>
      els.map((e) => e.closest('label')?.querySelector('span')?.textContent ?? ''),
    );
  expect(labels.slice(0, 3)).toEqual(['대회 범위', '팀', '선수']);

  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  // 지금 선수가 그 대회에 있으면 그대로
  await expect(page).toHaveURL(/\/p\/HYUN26%3ALLM-90\?.*c=c_[0-9a-f]{10}/);
  const teamSelect = page.getByRole('combobox', { name: /^팀/ });
  await expect(teamSelect.locator('option')).toHaveText(['톈진', '현대캐피탈']);
  // 선수 목록 = 이 대회에 나온 HYUNDAI 선수만 (다른 대회의 HYUNDAI 선수 제외)
  const playerSelect = page.getByRole('combobox', { name: /^선수/ });
  const prefixes = () =>
    playerSelect
      .locator('option')
      .evaluateAll((os) => [
        ...new Set(os.map((o) => (o as HTMLOptionElement).value.split(':')[0])),
      ]);
  await expect.poll(prefixes).toEqual(['HYUN26']);
  // 한국어 화면: 선수 목록은 국문 이름 (없으면 원본 이름)
  await expect(playerSelect.locator('option:checked')).toHaveText('#16 레오');
  await expect(playerSelect.locator('option', { hasText: '#20 이준협' })).toHaveCount(1);

  // 팀을 바꾸면 그 팀의 첫 선수로 (범위 유지)
  await teamSelect.selectOption({ label: '톈진' });
  await expect(page).toHaveURL(/\/p\/TJ%3A[^?]+\?.*c=c_[0-9a-f]{10}/);
  await expect.poll(prefixes).toEqual(['TJ']);
  await context.close();
});

test('선수 화면: #16 블로커 수별 = 기준값, 포지션 코드 매핑, 카드 추가·빼기', async ({
  browser,
}) => {
  const context = await browser.newContext({ locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto('/p/HYUN26%3ALLM-90');
  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  // 코드 1 = OH, 기록도 OH → 보정 표시 없음
  await expect(page.getByTestId('position-badge')).toContainText('아웃사이드 히터');
  await expect(page.getByTestId('position-badge')).not.toContainText('보정');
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

  // 포지션에 없는 카드 추가 (아웃사이드 히터 + 속공 효율)
  await expect(page.getByRole('heading', { name: '속공 효율' })).toHaveCount(0);
  await page.getByLabel('기록 추가').selectOption({ label: '속공 효율' });
  await expect(page.getByRole('heading', { name: '속공 효율' })).toBeVisible();
  await expect(page).toHaveURL(/[?&]w=/);
  // 빼기
  await page.getByRole('button', { name: '블로커 수별 공격 카드 빼기' }).click();
  await expect(page.getByRole('heading', { name: '블로커 수별 공격' })).toHaveCount(0);
  // 기본 구성으로
  await page.getByRole('button', { name: '포지션 기본 구성으로' }).click();
  await expect(page.getByRole('heading', { name: '블로커 수별 공격' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '속공 효율' })).toHaveCount(0);
  await context.close();
});

test('공통: 탭마다 마지막 화면 기억, 필터 줄은 스크롤해도 상단에 고정', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  // 선수 탭에서 선수·범위·필터·카드 구성을 정하고
  await page.goto('/p/HYUN26%3ALLM-90?set=2');
  await page.getByLabel('대회 범위').selectOption({ label: 'Fixture Cup' });
  await page.getByLabel('기록 추가').selectOption({ label: '속공 효율' });
  await expect(page).toHaveURL(/w=/);
  const saved = new URL(page.url());
  // 다른 탭에 갔다가 메뉴로 돌아오면 그대로
  await page.getByRole('navigation').getByRole('link', { name: '대회' }).click();
  await expect(page).toHaveURL(/\/c\//);
  await page.getByRole('navigation').getByRole('link', { name: '선수' }).click();
  await expect(page).toHaveURL(saved.pathname + saved.search);
  await expect(page.getByRole('heading', { name: '속공 효율' })).toBeVisible();
  await expect(page.getByRole('button', { name: '2세트' })).toHaveAttribute('aria-pressed', 'true');

  // 경기 화면을 끝까지 내려도 필터 줄이 헤더 바로 아래에 보인다
  await page.goto(FIXTURE_MATCH);
  await expect(page.getByTestId('total-home')).toBeVisible();
  await page.mouse.wheel(0, 4000);
  await page.waitForTimeout(400);
  const bar = page.getByRole('search');
  await expect(bar).toBeInViewport();
  const box = await bar.boundingBox();
  expect(box!.y).toBeLessThan(200);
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
  await expect(page.getByRole('heading', { name: '순위표' })).toBeVisible();
  expect(await page.locator('script[src*="accounts.google.com/gsi"]').count()).toBe(0);

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '데이터 관리' })).toBeVisible();
  await expect.poll(() => page.locator('script[src*="accounts.google.com/gsi"]').count()).toBe(1);
  // 메뉴에는 관리자 링크가 없다 (대회·경기·팀·선수·시뮬레이션)
  await expect(page.getByRole('navigation').getByRole('link')).toHaveCount(5);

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

// 전술 시뮬레이션 /s. 관리자 = GitHub 토큰·저장소가 설정된 브라우저 (편집·반영), 그 외 = 보기 전용
const ADMIN_INIT = () => {
  localStorage.setItem(
    'vd.admin.settings',
    JSON.stringify({ rootFolderId: '', repo: 'o/r', branch: 'main' }),
  );
  localStorage.setItem('vd.admin.githubToken', 'github_pat_E2E_FAKE_TOKEN');
};

/** GitHub API 를 가짜 저장소로 (CORS 포함) */
async function routeGitHub(page: Page, repo: FakeRepo) {
  await page.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const res = repo.handle(new URL(req.url()), {
      method: req.method(),
      body: req.postData() ?? undefined,
      headers: req.headers(),
    });
    await route.fulfill({
      status: res.status,
      headers: { ...cors, 'content-type': res.headers.get('content-type') ?? 'application/json' },
      body: await res.text(),
    });
  });
}

test('시뮬레이션 (관리자): 위치 지정·선수 강조·로테이션·교체·저장 → 반영', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1360, height: 1100 },
  });
  await context.addInitScript(ADMIN_INIT);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const repo = new FakeRepo();
  await routeGitHub(page, repo);

  await page.goto('/');
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '시뮬레이션' })
    .click();
  await expect(page).toHaveURL(/\/s$/);
  const bar = page.getByTestId('sim-admin-bar');
  await expect(bar).toContainText('관리자 편집');
  await expect(page.getByTestId('sim-publish')).toBeDisabled();
  const court = page.getByTestId('sim-court');
  await expect(court.locator('[data-testid^="sim-player-"]')).toHaveCount(6);

  // 선수 강조
  const moves = page.getByRole('region', { name: '우리 선수 위치 (아래 코트)' });
  await moves
    .getByRole('button', { name: /선택 \(코트에서 경로 강조\)/ })
    .last()
    .click();
  await expect(court.locator('[data-testid^="sim-player-"][data-focus]')).toHaveCount(1);
  await expect(page.getByRole('region', { name: '선택 선수' })).toContainText('세터');

  // 시작 위치: 📍 → 1번 중앙 원 (그 자리에 선 선수가 클릭을 막지 않는다)
  await moves
    .getByRole('button', { name: /시작 위치를 코트에서 지정/ })
    .last()
    .click();
  await court.getByTestId('cell-1M').click();
  await expect(page.getByRole('region', { name: '선택 선수' })).toContainText('1 중앙');
  await moves
    .getByLabel(/이동 구역$/)
    .last()
    .selectOption('2');
  await moves
    .getByLabel(/이동 세부구역$/)
    .last()
    .selectOption('C');
  await expect(page.getByRole('region', { name: '선택 선수' })).toContainText('2C');

  // 로테이션마다 따로
  const rot = page.getByRole('group', { name: '로테이션' });
  await rot.getByRole('button', { name: 'P6' }).click();
  await rot.getByRole('button', { name: 'P1' }).click();
  await expect(moves.getByLabel(/이동 구역$/).last()).toHaveValue('2');

  // 교체
  const sub = page.getByRole('region', { name: '선수 교체' });
  await sub.getByRole('button', { name: '교체' }).click();
  await expect(sub).toContainText('⇢');

  // 저장 → 반영 전 (이 브라우저 초안)
  await page.getByLabel('즐겨찾기 이름').fill('P1 리시브 테스트');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('tab', { name: /상황 1/ })).toHaveAttribute('aria-selected', 'true');
  await expect(bar).toContainText('반영되지 않은 변경');
  expect(repo.files.has('public/data/simulation.json')).toBe(false);

  // 반영 → 커밋 1개
  await page.getByTestId('sim-publish').click();
  await expect(bar).toContainText('반영했습니다');
  const doc = JSON.parse(repo.files.get('public/data/simulation.json')!);
  expect(doc.schemaVersion).toBe(1);
  expect(doc.favorites.map((f: { name: string }) => f.name)).toEqual(['P1 리시브 테스트']);
  expect(repo.commits.get(repo.ref)!.message).toMatch(/^data: simulation .* KST \(1\)$/);
  await expect(page.getByTestId('sim-publish')).toBeDisabled();

  // 보기 모드 미리보기: 설정 카드 대신 상황 정보
  await bar.getByRole('button', { name: '보기 모드로 미리보기' }).click();
  await expect(page.getByRole('region', { name: '초기 라인업 (P1 로테이션)' })).toHaveCount(0);
  await expect(page.getByTestId('sim-info')).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});

test('시뮬레이션 (일반 사용자): 반영된 상황·선수 선택·로테이션만, 편집 없음, 새 반영 자동 갱신', async ({
  browser,
}) => {
  const context = await browser.newContext({
    locale: 'ko-KR',
    viewport: { width: 1360, height: 1100 },
  });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // 관리자가 반영한 파일 (개발 데이터 경로)
  let favorites = [
    {
      name: '상대 1번 점프 서브',
      savedAt: '2026-10-30T03:00:00.000Z',
      state: {
        rotation: 1,
        scenario: 'serve',
        opp: { serveType: 'float', serveFrom: 1, to: { zone: 5, sub: 'M' } },
      },
    },
  ];
  await page.route('**/data-dev/simulation.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), favorites }),
    }),
  );
  await page.goto('/s');
  await expect(page.getByTestId('sim-admin-bar')).toHaveCount(0);
  await expect(page.getByText('관리자가 반영한 상황을 봅니다')).toBeVisible();
  // 상황 1 이 자동으로 열린다
  await expect(page.getByRole('tab', { name: /상황 1/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('sim-info')).toContainText('플로터');
  await expect(page.getByTestId('sim-info')).toContainText('5 중앙');
  // 편집 카드·저장·위치 지정 없음
  for (const name of [
    '초기 라인업 (P1 로테이션)',
    '선수 교체',
    '우리 선수 위치 (아래 코트)',
    '상대 플레이 (위 코트)',
  ]) {
    await expect(page.getByRole('region', { name })).toHaveCount(0);
  }
  await expect(page.getByLabel('즐겨찾기 이름')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '위치 초기화' })).toHaveCount(0);
  // 선수 선택(강조)과 로테이션은 된다
  const court = page.getByTestId('sim-court');
  await court.locator('[data-testid^="sim-player-"] [role="button"]').first().click();
  await expect(court.locator('[data-testid^="sim-player-"][data-focus]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /위치 지정/ })).toHaveCount(0);
  await page.getByRole('group', { name: '로테이션' }).getByRole('button', { name: 'P6' }).click();
  await expect(
    page.getByRole('group', { name: '로테이션' }).getByRole('button', { name: 'P6' }),
  ).toHaveAttribute('aria-pressed', 'true');
  // 관리자가 새로 반영하면 새로 고침 없이 (창으로 돌아올 때·주기적으로) 목록이 바뀐다
  // (관리자가 저장한 새 상황은 목록 앞에 들어간다 → 탭은 오래된 것부터 상황 1, 2)
  favorites = [
    { ...favorites[0]!, name: 'P6 수비', savedAt: '2026-10-30T04:00:00.000Z' },
    ...favorites,
  ];
  // 창으로 돌아오면 다시 받는다 (그 밖에는 30초마다)
  await page.evaluate(() => window.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByRole('tab', { name: /상황 2/ })).toBeVisible();
  // 보고 있던 상황은 그대로
  await expect(page.getByRole('tab', { name: /상황 1/ })).toHaveAttribute('aria-selected', 'true');
  expect(errors).toEqual([]);
  await context.close();
});
