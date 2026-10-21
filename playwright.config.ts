import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:5173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // 개발용 데이터(public/data-dev)를 만든 뒤 개발 서버를 띄운다
    command: 'npm run data:fixture && npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: !process.env.CI,
    // 관리자 화면 테스트용 (공개되어도 되는 값 형식의 가짜 ID)
    env: { VITE_GOOGLE_CLIENT_ID: 'e2e-test.apps.googleusercontent.com' },
  },
});
