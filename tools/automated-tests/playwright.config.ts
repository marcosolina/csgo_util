import { defineConfig, devices } from '@playwright/test'
import { settings } from './lib/settings'

/**
 * IxiGo's automated tests, run by hand against the local stack (docker/local) before each release.
 *
 * Loading the settings first is the host guard: an address that is not this PC throws here, before
 * any test runs or any request leaves.
 *
 * Projects, chosen by file suffix:
 *   setup (*.setup.ts)     the stack answers, the named demos are there (downloaded when missing), their replays are built;
 *   cleanup (*.teardown.ts) after everything that needs the setup: the suite's scratch nights removed;
 *   unit  (*.unit.spec.ts) the suite's own logic, no server of the stack;
 *   api   (*.api.spec.ts)  HTTP only, no browser;
 *   ui-pc, ui-phone (*.ui.spec.ts) the same browser specs on a PC screen and as a phone;
 *   slow  (*.slow.spec.ts) sweeps over every local demo, only with `npm run test:slow`.
 *
 * The browser is the Chromium already in the Playwright cache: @playwright/test is pinned to 1.60.0,
 * the release that ships Chromium 1223, so `npm install` downloads no browser.
 */
settings()

// `--headed` is on the runner's command line only; the workers import this file with their own, so
// the runner leaves the answer in the environment they inherit.
if (process.argv.includes('--headed')) process.env.IXIGO_TESTS_HEADED = '1'
const isHeaded = process.env.IXIGO_TESTS_HEADED === '1'

// The slow project exists only in a run started by `npm run test:slow`: npm names the script it runs
// in npm_lifecycle_event, which the workers inherit too, so every process sees the same projects.
const isSlowRun = process.env.npm_lifecycle_event === 'test:slow'

/** The PC: the size the evaluators measured at (1920 by 1080); maximised when watched. */
const pc = isHeaded
  ? { ...devices['Desktop Chrome'], viewport: null, deviceScaleFactor: undefined, launchOptions: { args: ['--start-maximized'] } }
  : { ...devices['Desktop Chrome'], viewport: { width: 1920, height: 1080 } }

/** A phone held upright, in Chromium: 390 by 844 CSS pixels at a pixel ratio of 3, touch. */
const phone = {
  ...devices['iPhone 13'],
  browserName: 'chromium' as const,
  viewport: { width: 390, height: 844 },
  screen: { width: 390, height: 844 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
}

export default defineConfig({
  testDir: 'tests',
  outputDir: 'test-results/',
  // The RCON stand-in rcon-api sends the tests' commands to, for the whole run (lib/rcon/standIn.ts)
  globalSetup: './lib/rcon/globalSetup.ts',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  // dem-manager builds one replay at a time and the PC also runs the stack: a few workers at most.
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },

  reporter: [['list'], ['html', { open: 'never' }], ['junit', { outputFile: 'test-results/junit.xml' }]],

  use: {
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },

  projects: [
    { name: 'setup', testMatch: /.*\.setup\.ts/, teardown: 'cleanup' },
    { name: 'cleanup', testMatch: /.*\.teardown\.ts/ },
    { name: 'unit', testMatch: /.*\.unit\.spec\.ts/ },
    { name: 'api', testMatch: /.*\.api\.spec\.ts/, dependencies: ['setup'] },
    { name: 'ui-pc', testMatch: /.*\.ui\.spec\.ts/, dependencies: ['setup'], use: pc },
    { name: 'ui-phone', testMatch: /.*\.ui\.spec\.ts/, dependencies: ['setup'], use: phone },
    ...(isSlowRun ? [{ name: 'slow', testMatch: /.*\.slow\.spec\.ts/, dependencies: ['setup'], timeout: 0, use: pc }] : []),
  ],
})
