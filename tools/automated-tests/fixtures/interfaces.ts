/** Options a spec sets with `test.use({...})`. */
export interface ITestOptions {
  /**
   * Problems the page is expected to log in this test: each console error, page error and answer of
   * 400 or more is matched against this pattern, and any it does not match fails the test. A test of
   * the replay page's 404 state, for one, expects the 404 of its own request. One pattern (alternatives
   * with `|`), not a list: Playwright reads a two-item list in `test.use` as a value and its options.
   */
  allowedProblems: RegExp | null
  /**
   * Every browser context aborts requests other than GET, so a test cannot change the stack by a
   * click; a test that must let the page send one answers it itself with `page.route`, or sets this.
   */
  allowWrites: boolean
}
