import js from '@eslint/js'
import globals from 'globals'
import security from 'eslint-plugin-security'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Flat config: the recommended rules of ESLint, typescript-eslint and the security plugin. A Node and
// Playwright project, so Node's globals; code that runs inside the page (page.evaluate, init scripts)
// is typed against the DOM by tsconfig.json.
export default defineConfig([
  globalIgnores(['node_modules', 'test-results', 'playwright-report', 'blob-report']),
  {
    files: ['**/*.ts', '**/*.js'],
    extends: [js.configs.recommended, tseslint.configs.recommended, security.configs.recommended],
    languageOptions: {
      globals: globals.node,
    },
  },
])
