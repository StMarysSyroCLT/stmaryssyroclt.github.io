// Browser tests for the website. See tests/README.md for what they check, in plain English.
// Run with: npm test   (it starts scripts/serve-local.py on port 8000 by itself)
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  // The small local preview server handles a couple of browsers at a time reliably.
  workers: 2,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    baseURL: 'http://localhost:8000',
    ...devices['Desktop Chrome'],
  },
  webServer: {
    command: 'python3 scripts/serve-local.py',
    url: 'http://localhost:8000/',
    reuseExistingServer: !process.env.CI,
  },
});
