import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/space-chart/',
  worker: { format: 'es' },
  build: {
    target: 'es2022', chunkSizeWarningLimit: 1200,
    // satellite.js carries an optional Node-only part that never reaches the browser bundle.
    rolldownOptions: { onLog(level, log, next) { if (!String(log.message).includes('satellite.js/wasm-build')) next(level, log) } },
  },
  test: { include: ['tests/*.test.ts'] },
})
