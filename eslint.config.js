import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import i18next from 'eslint-plugin-i18next';
import prettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      'dist',
      'node_modules',
      'public',
      'reference',
      'docs',
      'tests/fixtures',
      'tests/golden',
      'test-results',
      'playwright-report',
      '2026 Friendlymatch',
      'volleyball-dashboard-kit',
    ],
  },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    // 화면 문구는 모두 i18n (CLAUDE.md 3). JSX 안의 글자·사용자에게 보이는 속성 문자열을 막는다.
    files: ['src/**/*.tsx'],
    plugins: { i18next },
    rules: {
      'i18next/no-literal-string': [
        'error',
        {
          mode: 'jsx-only',
          // 글자(한글·영문 등)가 없는 문자열(구분자·기호·숫자)과 전부 대문자인 코드값은 허용
          words: { exclude: [/^[^\p{L}]*$/u, '[A-Z_-]+'] },
          'jsx-attributes': {
            exclude: [
              'className',
              'style',
              'type',
              'key',
              'id',
              'width',
              'height',
              'to',
              'href',
              'path',
              'role',
              'rel',
              'target',
              'lang',
              'htmlFor',
              'name',
              'k',
              'tip',
              'code',
              'titleKey',
              'testId',
              'data-.*',
              'aria-(hidden|current|controls|describedby|labelledby|expanded|pressed|haspopup|live)',
              'viewBox',
              'd',
              'fill',
              'stroke',
            ],
          },
        },
      ],
    },
  },
  {
    // 엔진은 순수 함수 (CLAUDE.md 1): DOM·fetch 금지
    files: ['src/engine/**/*.ts'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': [
        'error',
        'window',
        'document',
        'fetch',
        'localStorage',
        'sessionStorage',
        'navigator',
        'XMLHttpRequest',
      ],
    },
  },
  {
    // 토큰이 콘솔에 찍히지 않게 (CLAUDE.md 6). 관리자 동기화·화면은 console 자체를 금지
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-console': ['error', { allow: ['warn'] }] },
  },
  {
    files: ['src/sync/**/*.ts', 'src/pages/admin/**/*.tsx'],
    rules: { 'no-console': 'error' },
  },
  {
    // 개발 전용 미리보기 (배포 빌드에 포함 안 됨). 섹션 이름은 컴포넌트명이라 i18n 하지 않는다
    files: ['src/pages/dev/**/*.tsx'],
    rules: { 'i18next/no-literal-string': 'off' },
  },
  {
    files: ['tests/**/*.{ts,tsx}', 'scripts/**/*.ts', '*.config.ts'],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
