import type { MarketplacePackage } from '@/lib/api/marketplace'

export const ALL_MODULES = 'all'

/** Distinct, sorted categories of the published modules, skipping blanks. */
export function moduleCategories(modules: MarketplacePackage[]): string[] {
  const names = modules.map((module) => module.category?.trim() ?? '').filter(Boolean)
  return [...new Set(names)].sort((a, b) => a.localeCompare(b))
}

/** Keeps modules whose category matches (or all) and whose searchable text holds every word of the query. */
export function filterModules(modules: MarketplacePackage[], filter: { query: string; category: string }): MarketplacePackage[] {
  const terms = filter.query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  return modules.filter((module) => {
    if (filter.category !== ALL_MODULES && module.category !== filter.category) return false
    if (terms.length === 0) return true
    const haystack = searchableText(module)
    return terms.every((term) => haystack.includes(term))
  })
}

function searchableText(module: MarketplacePackage): string {
  return [
    module.name, module.category, module.summary,
    ...(module.outcomes ?? []), ...(module.requirements ?? []),
    ...(module.components ?? []).flatMap((component) => [component.name, component.summary, ...(component.includes ?? [])]),
  ].filter(Boolean).join(' ').toLocaleLowerCase()
}

/** Module requirements as people read them: the template's stock sentence about existing records is rewritten. */
export function readableRequirement(value: string): string {
  if (/^add your organization.?s initial records before using this (setup|module) in daily operations\.?$/i.test(value.trim())) {
    return 'Add your existing records before using this for day-to-day work.'
  }
  return value.trim()
}

/** Names of everything installing the module adds: its included components, or the module itself when it lists none. */
export function installedItems(module: MarketplacePackage): string[] {
  const names = (module.components ?? []).map((component) => component.name.trim()).filter(Boolean)
  return names.length > 0 ? names : [module.name]
}
