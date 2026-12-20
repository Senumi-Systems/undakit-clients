// Fails when any ESLint rule reports more problems than the checked-in
// baseline, so the existing backlog can only shrink. Run with --update to
// lower the baseline after fixing problems.
import { readFileSync, writeFileSync } from 'node:fs'
import { ESLint } from 'eslint'

const BASELINE = new URL('../lint-baseline.json', import.meta.url)
// CI checks the Engine out under engine/; only Studio sources count.
const results = await new ESLint({ cache: true, cacheLocation: 'node_modules/.cache/eslint/', cacheStrategy: 'content' }).lintFiles(['src', 'scripts'])
const counts = {}
for (const result of results) {
  for (const message of result.messages) {
    if (message.severity < 2) continue
    const key = message.ruleId ?? 'parse-error'
    counts[key] = (counts[key] ?? 0) + 1
  }
}
const sorted = Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)))

if (process.argv.includes('--update')) {
  writeFileSync(BASELINE, JSON.stringify(sorted, null, 2) + '\n')
  console.log('Lint baseline updated:', Object.values(sorted).reduce((sum, value) => sum + value, 0), 'errors')
  process.exit(0)
}

const baseline = JSON.parse(readFileSync(BASELINE, 'utf8'))
const regressions = Object.entries(sorted).filter(([rule, count]) => count > (baseline[rule] ?? 0))
if (regressions.length > 0) {
  const formatter = await new ESLint({ cache: true, cacheLocation: 'node_modules/.cache/eslint/', cacheStrategy: 'content' }).loadFormatter('stylish')
  const offending = new Set(regressions.map(([rule]) => rule))
  console.log(await formatter.format(results.map((result) => ({ ...result, messages: result.messages.filter((message) => message.severity === 2 && offending.has(message.ruleId ?? 'parse-error')) }))))
  for (const [rule, count] of regressions) console.error(`${rule}: ${count} errors, baseline allows ${baseline[rule] ?? 0}`)
  process.exit(1)
}
const improved = Object.entries(baseline).filter(([rule, count]) => (sorted[rule] ?? 0) < count)
if (improved.length > 0) console.log('Lint improved; lower the baseline with `bun run lint:ci --update`:', improved.map(([rule]) => rule).join(', '))
console.log('Lint within baseline:', Object.values(sorted).reduce((sum, value) => sum + value, 0), 'errors')
