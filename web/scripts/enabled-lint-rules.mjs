// Lists every lint rule enabled at "error" for any Studio file kind, so the
// message test and the docs generator see the same set.
import { ESLint } from 'eslint'

const SAMPLES = ['src/components/forms/FormSection.tsx', 'src/components/ui/button.tsx', 'src/lib/browser-storage.ts', 'src/lib/cart-store.test.ts', 'scripts/lint-ratchet.mjs']

export async function enabledLintRules(cwd = process.cwd()) {
  const eslint = new ESLint({ cwd })
  const rules = new Set()
  for (const file of SAMPLES) {
    const config = await eslint.calculateConfigForFile(file)
    for (const [name, value] of Object.entries(config.rules ?? {})) if ((Array.isArray(value) ? value[0] : value) === 2) rules.add(name)
  }
  return [...rules].sort()
}

if (import.meta.url === `file://${process.argv[1]}`) console.log((await enabledLintRules()).join('\n'))
