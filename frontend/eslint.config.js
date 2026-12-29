import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // Firestore documents are untyped JSON at the boundary; `any` is used
      // deliberately in service mappers and catch blocks throughout the app.
      '@typescript-eslint/no-explicit-any': 'off',
      // Allow intentionally unused params/catches prefixed with `_`.
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // Loading flags are toggled at the top of subscription effects before the
      // async listener resolves; this pattern is intentional across the app.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
])
