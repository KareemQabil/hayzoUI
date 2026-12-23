import { defineConfig, devices } from '@playwright/test'
import path from 'node:path'

// Two things are tested, both already built:
//   the site       ../dist                 (`pnpm build`)
//   the consumers  $HAYZO_CONSUMERS        (`node scripts/release/consumer.mjs --out <dir>`)
const consumers = process.env.HAYZO_CONSUMERS ?? path.resolve(import.meta.dirname, '../node_modules/.cache/hayzo-consumers')
const site = process.env.HAYZO_SITE ?? path.resolve(import.meta.dirname, '../dist')
/** `next dev` too: React reports attribute mismatches in development only. One browser is enough for that. */
const nextDev = process.env.HAYZO_NEXT_DEV === '1'

const server = (name: string, command: string, port: number, extra = {}) => ({ name, command, url: `http://127.0.0.1:${port}/`, reuseExistingServer: false, timeout: 60_000, ...extra })

export default defineConfig({
  testDir: 'specs',
  // Not *.spec.ts: the repository's Vitest run would collect those.
  testMatch: '*.e2e.ts',
  outputDir: 'node_modules/.cache/test-results', // ignored by git
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : 1,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { locale: 'ar-EG', timezoneId: 'Africa/Cairo', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', use: devices['Desktop Chrome'] },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
  ],
  webServer: [
    server('site', `node serve.mjs "${site}" 4310`, 4310),
    server('vite', `node serve.mjs "${path.join(consumers, 'vite/dist')}" 4311`, 4311),
    server('next', `node "${path.join(consumers, 'next/.next/standalone/server.js')}"`, 4312, { env: { PORT: '4312', HOSTNAME: '127.0.0.1' } }),
    ...(nextDev ? [server('next-dev', 'npx next dev --port 4313 --hostname 127.0.0.1', 4313, { cwd: path.join(consumers, 'next'), env: { NEXT_TELEMETRY_DISABLED: '1' } })] : []),
  ],
})
