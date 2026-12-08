import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@root/engine': path.resolve(__dirname, 'packages/engine/src/index.ts'),
      '@root/shared': path.resolve(__dirname, 'packages/shared/src/index.ts'),
      '@root/testkit': path.resolve(__dirname, 'packages/testkit/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
  },
});
