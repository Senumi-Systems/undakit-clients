// Every lint rule enabled at "error" must have a Studio message (problem and
// fix, with a before/after example), so a rule added later without one fails CI.
import assert from 'node:assert/strict'
import { RULE_MESSAGES } from '../eslint-rules/messages.js'
import { enabledLintRules } from './enabled-lint-rules.mjs'

const rules = await enabledLintRules()
const missing = rules.filter((rule) => !RULE_MESSAGES[rule])
assert.deepEqual(missing, [], `Lint rules without a message in eslint-rules/messages/*.js: ${missing.join(', ')}`)
for (const rule of rules) {
  const { problem, fix, before, after } = RULE_MESSAGES[rule]
  for (const [key, value] of Object.entries({ problem, fix, before, after })) assert.ok(typeof value === 'string' && value.trim() !== '', `${rule}: empty ${key}`)
  assert.ok(fix.startsWith('Fix: '), `${rule}: fix must start with "Fix: "`)
}
console.log(`Lint messages: ${rules.length} rules covered`)
