/// <reference types="vitest/config" />
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** public/data-dev/ (개발용 데이터, 실제 경기 포함)는 배포 빌드에 넣지 않는다 */
function excludeDevData(): Plugin {
  let outDir = 'dist';
  return {
    name: 'exclude-dev-data',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      rmSync(resolve(outDir, 'data-dev'), { recursive: true, force: true });
    },
  };
}

export default defineConfig({
  plugins: [react(), excludeDevData()],
  server: { port: 5173, strictPort: true },
  test: {
    include: ['tests/engine/**/*.test.ts', 'tests/unit/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
