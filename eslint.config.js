import js from '@eslint/js'
import globals from 'globals'
export default [
  {
    ignores: [
      '.wrangler/**',
      'dist/**',
      'playwright-report/**',
      'test-results/**',
    ],
  },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: globals.browser,
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^React$' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['*.js', 'tests/*.js', 'e2e/*.js'],
    languageOptions: { globals: globals.node },
  },
]
