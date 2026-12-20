// Strict lint gate. See docs/lint-rules.md for what each group enforces and
// which React guidance it comes from. Existing violations are recorded per
// rule in lint-baseline.json (scripts/lint-ratchet.mjs); new ones fail CI.
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import eslintReact from '@eslint-react/eslint-plugin'
import noEffect from 'eslint-plugin-react-you-might-not-need-an-effect'
import sonarjs from 'eslint-plugin-sonarjs'
import jsxA11y from 'eslint-plugin-jsx-a11y-x'
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'
import studio from './eslint-rules/index.js'
import { SONAR_RULES } from './eslint-rules/sonar-rules.js'
import { messagesProcessor } from './eslint-rules/messages.js'

// Raise every rule of a preset to "error", keeping its options.
const isOff = (value) => value === 'off' || value === 0 || (Array.isArray(value) && (value[0] === 'off' || value[0] === 0))
const asErrors = (rules) =>
  Object.fromEntries(Object.entries(rules ?? {}).map(([name, value]) => [name, isOff(value) ? value : Array.isArray(value) ? ['error', ...value.slice(1)] : 'error']))

const EFFECT_HOOKS = ['useEffect', 'useLayoutEffect', 'useInsertionEffect']
const EFFECT_PATTERN = `/^(${EFFECT_HOOKS.join('|')})$/`
const EFFECT_MESSAGE =
  'useEffect, useLayoutEffect and useInsertionEffect are banned in Studio: they re-sync state after render and cause stale data. ' +
  'Fix: derive the value during render, move it into the event handler, use TanStack Query for data, useSyncExternalStore for subscriptions, a `key` to reset state, or a ref callback for the DOM.'

// Every eslint-plugin-react-hooks v7 rule (React Compiler diagnostics included).
const allReactHooksRules = Object.fromEntries(Object.keys(reactHooks.rules).map((name) => [`react-hooks/${name}`, 'error']))

// @eslint-react re-implements several react-hooks rules; react-hooks stays the
// single source for those so one problem is not counted twice.
const eslintReactRules = {
  ...asErrors(eslintReact.configs['strict-type-checked'].rules),
  ...Object.fromEntries(Object.keys(eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'].rules).map((name) => [name.replace('react-hooks/', '@eslint-react/'), 'off'])),
  '@eslint-react/no-duplicate-key': 'error',
  '@eslint-react/no-unused-state': 'error',
  '@eslint-react/no-missing-context-display-name': 'error',
  '@eslint-react/dom-no-unknown-property': 'error',
  '@eslint-react/dom-no-string-style-prop': 'error',
}

const studioRules = Object.fromEntries(Object.keys(studio.rules).map((name) => [`studio/${name}`, 'error']))

const BANNED_DISABLES = ['react-hooks/*', '@eslint-react/*', 'react-you-might-not-need-an-effect/*', 'studio/*', 'no-restricted-imports', 'no-restricted-syntax', 'no-restricted-globals', 'no-restricted-properties']
const TESTS = ['**/*.test.{ts,tsx}', 'src/test/**']
const FIXTURES = ['**/*.fixture.{ts,tsx}', '**/fixtures/**', '**/__fixtures__/**']

export default defineConfig([
  globalIgnores(['dist', 'src/generated/**', '**/*.gen.ts']),
  comments.recommended,
  {
    // Rewrites every message to Studio's problem + fix text (eslint-rules/messages.js).
    files: ['**/*.{js,mjs,ts,tsx}'],
    processor: messagesProcessor,
  },
  {
    rules: {
      '@eslint-community/eslint-comments/no-restricted-disable': ['error', ...BANNED_DISABLES],
      '@eslint-community/eslint-comments/require-description': ['error', { ignore: ['eslint-enable'] }],
      '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
      '@eslint-community/eslint-comments/no-unused-disable': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
      reactRefresh.configs.vite,
      jsxA11y.configs.strict,
    ],
    plugins: {
      'react-hooks': reactHooks,
      '@eslint-react': eslintReact,
      'react-you-might-not-need-an-effect': noEffect,
      studio,
      sonarjs,
    },
    languageOptions: {
      globals: globals.browser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    settings: { 'react-x': { version: '19' } },
    rules: {
      ...allReactHooksRules,
      ...eslintReactRules,
      ...asErrors(noEffect.configs.strict.rules),
      ...Object.fromEntries(SONAR_RULES.map((name) => [`sonarjs/${name}`, 'error'])),
      ...asErrors(jsxA11y.configs.strict.rules),
      ...studioRules,

      // Total ban on effects: imports, React.useEffect, and bare calls.
      'no-restricted-imports': ['error', { paths: [{ name: 'react', importNames: EFFECT_HOOKS, message: EFFECT_MESSAGE }] }],
      'no-restricted-syntax': [
        'error',
        { selector: `CallExpression[callee.name=${EFFECT_PATTERN}]`, message: EFFECT_MESSAGE },
        { selector: `MemberExpression[property.name=${EFFECT_PATTERN}]`, message: EFFECT_MESSAGE },
      ],

      // Browser storage goes through src/lib/browser-storage.ts.
      'no-restricted-globals': [
        'error',
        { name: 'localStorage', message: 'Direct localStorage access throws when storage is blocked. Fix: use readLocalValue/writeLocalValue from src/lib/browser-storage.ts.' },
        { name: 'sessionStorage', message: 'Direct sessionStorage access throws when storage is blocked. Fix: use readSessionValue/writeSessionValue from src/lib/browser-storage.ts.' },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'localStorage', message: 'Direct window.localStorage access throws when storage is blocked. Fix: use readLocalValue/writeLocalValue from src/lib/browser-storage.ts.' },
        { object: 'window', property: 'sessionStorage', message: 'Direct window.sessionStorage access throws when storage is blocked. Fix: use readSessionValue/writeSessionValue from src/lib/browser-storage.ts.' },
      ],

      // Code smells and size limits.
      complexity: ['error', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 4],
      'max-nested-callbacks': ['error', 4],
      'max-lines-per-function': ['error', { max: 150, skipBlankLines: true, skipComments: true }],
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'sonarjs/cognitive-complexity': ['error', 15],
      'no-nested-ternary': 'error',
      eqeqeq: ['error', 'always'],
      'no-param-reassign': ['error', { props: true }],
      'prefer-const': 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
      'no-else-return': 'error',
      'no-implicit-coercion': 'error',
      'no-var': 'error',
      'object-shorthand': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/no-unnecessary-condition': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/lib/browser-storage.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    // The component library is the one place that renders intrinsic elements
    // and wraps third-party UI packages.
    files: ['src/components/ui/**'],
    rules: { 'studio/no-native-control': 'off', 'studio/library-only-jsx': 'off', 'studio/library-only-imports': 'off' },
  },
  {
    // Tests and fixtures may name pack vocabulary and keep fixture rows.
    files: [...TESTS, ...FIXTURES],
    rules: { 'studio/no-vertical-vocabulary': 'off', 'studio/no-stale-row-copy': 'off', 'studio/library-only-jsx': 'off' },
  },
  {
    // Tests: long describe blocks and repeated fixture strings are normal.
    files: TESTS,
    rules: {
      'max-lines-per-function': 'off',
      'max-lines': 'off',
      'max-nested-callbacks': 'off',
      'sonarjs/no-duplicate-string': 'off',
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
    },
  },
])
