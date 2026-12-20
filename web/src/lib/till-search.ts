import type { CatalogueRow } from './till-catalogue'

/** Which row fields play which part. Only `key` and `title` are required; the rest switch a rule on when bound. */
export interface SearchBindings {
  key: string
  title: string
  localName?: string
  shelfCode?: string
  barcode?: string
  stock?: string
}

/** Exact word beats word start beats code. */
export type MatchTier = 'exact' | 'start' | 'code'

const TIER_ORDER: Record<MatchTier, number> = { exact: 1, start: 2, code: 3 }
const MAX_TYPO_DISTANCE = 2
const MIN_TYPO_LENGTH = 3
const MAX_QUANTITY_DIGITS = 3
const titleOrder = new Intl.Collator(undefined, { sensitivity: 'base' })

export interface IndexedItem {
  key: string
  row: CatalogueRow
  title: string
  words: string[]
  code: string
  barcode: string
  outOfStock: boolean
}

/** Precomputed once per catalogue load so each keystroke only compares strings. */
export interface CatalogueIndex {
  items: IndexedItem[]
  vocabulary: string[]
}

export interface SearchHit {
  key: string
  row: CatalogueRow
  title: string
  match: MatchTier
  outOfStock: boolean
}

export interface SearchOptions {
  /** Best-seller position per item key; 1 is the top seller. Items without a position rank after the ranked ones. */
  ranks?: ReadonlyMap<string, number>
  /** Trims `items` only; `total` always counts every match. */
  limit?: number
  /** Drops out-of-stock items before counting, so `total` counts only the in-stock matches. */
  inStockOnly?: boolean
}

export interface TillSearchResult {
  items: SearchHit[]
  total: number
  /** Leading count typed before the words ("3 unga" gives 3). Absent for a bare number. */
  quantity?: number
  /** Closest catalogue spelling, only when nothing matches. */
  suggestion?: string
}

/** Lower case, accents removed: "Café Crème" becomes "cafe creme". */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase()
}

function words(value: string): string[] {
  return normalizeText(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
}

/** Letters and digits only, so "JMF-2KG" and "jmf 2kg" compare equal. */
function compact(value: string): string {
  return normalizeText(value).replace(/[^\p{L}\p{N}]/gu, '')
}

function textField(row: CatalogueRow, field: string | undefined): string {
  if (!field) return ''
  const value = row[field]
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function isOutOfStock(row: CatalogueRow, field: string | undefined): boolean {
  if (!field) return false
  const raw = row[field]
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return false
  const level = Number(raw)
  return Number.isFinite(level) && level <= 0
}

export function buildCatalogueIndex(rows: CatalogueRow[], bindings: SearchBindings): CatalogueIndex {
  const items = rows.map((row): IndexedItem => {
    const key = String(row[bindings.key] ?? '')
    const title = textField(row, bindings.title) || key
    const local = textField(row, bindings.localName)
    return {
      key,
      row,
      title,
      words: [...words(title), ...words(local)],
      code: compact(textField(row, bindings.shelfCode)),
      barcode: compact(textField(row, bindings.barcode)),
      outOfStock: isOutOfStock(row, bindings.stock),
    }
  })
  const vocabulary = [...new Set(items.flatMap((item) => item.words))]
  return { items, vocabulary }
}

/** A leading 1-3 digit number followed by words is a quantity; a bare number is a code. */
export function splitQuantity(text: string): { quantity?: number; query: string } {
  const match = text.trim().match(new RegExp(`^([1-9]\\d{0,${MAX_QUANTITY_DIGITS - 1}})\\s+(.+)$`))
  return match ? { quantity: Number(match[1]), query: match[2] } : { query: text.trim() }
}

function codeMatches(item: IndexedItem, token: string): boolean {
  if (item.code && token.length >= MIN_TYPO_LENGTH && item.code.startsWith(token)) return true
  if (item.code !== '' && item.code === token) return true
  if (!/^\d+$/.test(token) || item.barcode === '') return false
  return item.barcode === token || (token.length >= 4 && item.barcode.endsWith(token))
}

function tokenTier(item: IndexedItem, token: string): MatchTier | undefined {
  if (item.words.includes(token)) return 'exact'
  if (item.words.some((word) => word.startsWith(token))) return 'start'
  return codeMatches(item, token) ? 'code' : undefined
}

/** Every token must match somewhere; the item's tier is its weakest token. */
function matchItem(item: IndexedItem, tokens: string[]): MatchTier | undefined {
  let weakest: MatchTier = 'exact'
  for (const token of tokens) {
    const tier = tokenTier(item, token)
    if (!tier) return undefined
    if (TIER_ORDER[tier] > TIER_ORDER[weakest]) weakest = tier
  }
  return weakest
}

function byNumber(a: number, b: number): number {
  return a === b ? 0 : a < b ? -1 : 1
}

function compareHits(ranks: ReadonlyMap<string, number> | undefined) {
  const rankOf = (hit: SearchHit) => (ranks ? (ranks.get(hit.key) ?? Number.MAX_SAFE_INTEGER) : 0)
  return (a: SearchHit, b: SearchHit) => byNumber(TIER_ORDER[a.match], TIER_ORDER[b.match])
    || byNumber(rankOf(a), rankOf(b))
    || byNumber(Number(a.outOfStock), Number(b.outOfStock))
    || titleOrder.compare(a.title, b.title)
}

/** Levenshtein distance, or undefined when it exceeds MAX_TYPO_DISTANCE. */
function editDistance(a: string, b: string): number | undefined {
  if (Math.abs(a.length - b.length) > MAX_TYPO_DISTANCE) return undefined
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      const substitution = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, substitution)
    }
    previous = current
  }
  const distance = previous[b.length]
  return distance <= MAX_TYPO_DISTANCE ? distance : undefined
}

function closestWord(vocabulary: string[], token: string): string | undefined {
  let best: { word: string; distance: number } | undefined
  for (const word of vocabulary) {
    const distance = editDistance(token, word)
    if (distance === undefined) continue
    if (!best || distance < best.distance || (distance === best.distance && word < best.word)) best = { word, distance }
  }
  return best?.word
}

/** Corrects only the words that match nothing; a number or a short word is never "corrected". */
function suggestSpelling(index: CatalogueIndex, tokens: string[], quantity: number | undefined): string | undefined {
  let changed = false
  const corrected = tokens.map((token) => {
    if (token.length < MIN_TYPO_LENGTH || /^\d+$/.test(token) || index.vocabulary.some((word) => word.startsWith(token))) return token
    const word = closestWord(index.vocabulary, token)
    if (!word) return token
    changed = true
    return word
  })
  if (!changed) return undefined
  return [quantity === undefined ? '' : String(quantity), ...corrected].filter(Boolean).join(' ')
}

/** Ranks and filters a precomputed index against what the cashier typed. */
export function searchCatalogue(index: CatalogueIndex, text: string, options: SearchOptions = {}): TillSearchResult {
  const { quantity, query } = splitQuantity(text)
  const tokens = words(query)
  const hits: SearchHit[] = []
  if (tokens.length > 0) {
    for (const item of index.items) {
      if (options.inStockOnly && item.outOfStock) continue
      const match = matchItem(item, tokens)
      if (match) hits.push({ key: item.key, row: item.row, title: item.title, match, outOfStock: item.outOfStock })
    }
    hits.sort(compareHits(options.ranks))
  }
  return {
    items: options.limit === undefined ? hits : hits.slice(0, options.limit),
    total: hits.length,
    quantity,
    suggestion: hits.length === 0 ? suggestSpelling(index, tokens, quantity) : undefined,
  }
}
