// Every enabled lint rule has a Studio message: the problem in plain words and
// the fix. The `messages` processor rewrites each reported message to
//   <problem> <fix> See docs/lint-rules.md#<anchor>. [<rule id>: <original detail>]
// keeping the rule id, so the ratchet baseline still keys by rule.
// scripts/lint-messages.test.mjs fails when an enabled rule has no entry.
import core from './messages/core.js'
import react from './messages/react.js'
import studio from './messages/studio.js'
import typescript from './messages/typescript.js'

export const RULE_MESSAGES = { ...core, ...react, ...studio, ...typescript }

export const ruleAnchor = (ruleId) => ruleId.replace(/^@/, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase()
export const DOC = 'docs/lint-rules.md'

function rewrite(message) {
  const entry = message.ruleId ? RULE_MESSAGES[message.ruleId] : undefined
  if (!entry) return message
  const link = `See ${DOC}#${ruleAnchor(message.ruleId)}.`
  // Own messages already state problem and fix per selector; add the rule id only.
  const text = entry.own ? `${message.message} ${link} [${message.ruleId}]` : `${entry.problem} ${entry.fix} ${link} [${message.ruleId}: ${message.message}]`
  return { ...message, message: text }
}

export const messagesProcessor = {
  meta: { name: 'studio-messages' },
  supportsAutofix: true,
  preprocess: (text) => [text],
  postprocess: (lists) => lists.flat().map(rewrite),
}
