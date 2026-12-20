// The sonarjs rules Studio enables: code smells and likely bugs. Rules that
// duplicate typescript-eslint or core ESLint rules, and framework rules for
// stacks Studio does not use (Express, AWS, crypto), are left out.
export const SONAR_RULES = [
  'cognitive-complexity', 'no-duplicate-string', 'no-identical-functions', 'no-collapsible-if', 'no-all-duplicated-branches',
  'no-duplicated-branches', 'no-identical-conditions', 'no-identical-expressions', 'no-inverted-boolean-check', 'no-redundant-boolean',
  'no-redundant-jump', 'no-small-switch', 'prefer-immediate-return', 'prefer-single-boolean-return', 'no-gratuitous-expressions',
  'no-collection-size-mischeck', 'no-element-overwrite', 'no-empty-collection', 'no-unused-collection', 'no-use-of-empty-return-value',
  'no-ignored-return', 'non-existent-operator', 'no-nested-switch', 'no-nested-template-literals', 'no-dead-store', 'no-nested-assignment',
  'no-selector-parameter', 'no-undefined-argument', 'no-redundant-optional', 'no-unenclosed-multiline-block', 'prefer-read-only-props',
  'function-return-type', 'different-types-comparison', 'no-floating-point-equality', 'no-alphabetical-sort', 'no-misleading-array-reverse',
  'pseudo-random', 'code-eval', 'concise-regex', 'duplicates-in-character-class', 'single-character-alternation', 'super-linear-regex',
  'use-type-alias', 'prefer-specific-assertions', 'testing-library-query-assertion', 'no-array-delete', 'no-same-line-conditional',
  'no-invariant-returns', 'no-useless-increment', 'no-try-promise', 'no-redundant-assignments',
]
