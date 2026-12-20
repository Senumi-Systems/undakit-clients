import { humanizeIdentifier } from '@/components/layout/module-navigation'

// The record type's plural label, as the list titles and bulk messages name it ("Customers").
// Pluralises the last word of the humanized doctype name.
export function recordTypePlural(doctype: string): string {
  const source = doctype.trim()
  if (!source) return 'Records'
  const readable = humanizeIdentifier(source)
  const words = readable.split(/\s+/)
  const last = words[words.length - 1] || readable
  const lower = last.toLowerCase()
  const plural = lower.endsWith('y') && !/[aeiou]y$/.test(lower)
    ? `${last.slice(0, -1)}ies`
    : /(?:ss|us|is|x|ch|sh)$/i.test(lower) ? `${last}es`
      : lower.endsWith('s') ? last
        : `${last}s`
  words[words.length - 1] = plural
  return words.join(' ')
}

// The record type's noun for a count, lower-cased: "customer" for one, "customers" otherwise.
export function recordNoun(doctype: string, count: number): string {
  return count === 1 ? humanizeIdentifier(doctype.trim()).toLowerCase() : recordTypePlural(doctype).toLowerCase()
}
