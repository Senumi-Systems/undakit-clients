import { Chip } from '@/components/ui/chip'
import { ALL_PRODUCTS, sameFilter, type CategoryGroup, type TillFilter } from '@/lib/till-product'

/**
 * The filter chips above the product list: All (the default), Favourites and Recent when there are any, then one chip per
 * category from the catalogue. A tap on the chip that is on goes back to All.
 */
export function ProductFinderFilters({ filter, onFilter, total, favourites, recent, categories }: Readonly<{
  filter: TillFilter
  onFilter: (next: TillFilter) => void
  total: number
  favourites: number
  recent: number
  categories: CategoryGroup[]
}>) {
  const chips: Array<{ key: string; label: string; count: number; value: TillFilter }> = [
    { key: 'all', label: 'All', count: total, value: ALL_PRODUCTS },
    ...(favourites > 0 ? [{ key: 'favourites', label: 'Favourites', count: favourites, value: { kind: 'favourites' } as TillFilter }] : []),
    ...(recent > 0 ? [{ key: 'recent', label: 'Recent', count: recent, value: { kind: 'recent' } as TillFilter }] : []),
    ...categories.map((group) => ({ key: `category:${group.value}`, label: group.label, count: group.count, value: { kind: 'category', value: group.value } as TillFilter })),
  ]
  return (
    <div role="group" aria-label="Filter products" className="ws-scroll-row -mx-0.5 flex gap-1.5 overflow-x-auto px-0.5 py-0.5">
      {chips.map((chip) => {
        const pressed = sameFilter(filter, chip.value)
        return (
          <Chip key={chip.key} pressed={pressed} count={chip.count} onClick={() => onFilter(pressed ? ALL_PRODUCTS : chip.value)}>
            {chip.label}
          </Chip>
        )
      })}
    </div>
  )
}
