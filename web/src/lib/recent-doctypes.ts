import { getSitePrefix } from './basepath'

// Scope localStorage keys by site to prevent cross-site data leakage.
// Without site scoping, recents/favorites from one site would appear on
// another site (same origin), leading to 404s when clicking items that
// don't exist on the current site.
const SITE_SCOPE = getSitePrefix() || '_default'

const STORAGE_KEY = `undakit_recent_doctypes_${SITE_SCOPE}`
const FAVORITES_KEY = `undakit_favorite_doctypes_${SITE_SCOPE}`
const MAX_RECENT = 6
let recentMemory: RecentDocType[] = []
let favoritesMemory: RecentDocType[] = []

export type RecentDocType = { name: string; label: string; icon?: string }

export function getRecentDoctypes(): RecentDocType[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const value = JSON.parse(raw)
      if (Array.isArray(value)) recentMemory = value
    }
    return recentMemory
  } catch { return recentMemory }
}

export function recordDoctypeVisit(dt: RecentDocType) {
  const recent = getRecentDoctypes().filter(r => r.name !== dt.name)
  recent.unshift(dt)
  recentMemory = recent.slice(0, MAX_RECENT)
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(recentMemory)) } catch { /* Recents remain available for this session. */ }
}

export function getFavorites(): RecentDocType[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY)
    if (raw) {
      const value = JSON.parse(raw)
      if (Array.isArray(value)) favoritesMemory = value
    }
    return favoritesMemory
  } catch { return favoritesMemory }
}

export function toggleFavorite(dt: RecentDocType): boolean {
  const favs = getFavorites()
  const idx = favs.findIndex(f => f.name === dt.name)
  if (idx >= 0) {
    favs.splice(idx, 1)
    favoritesMemory = favs
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs)) } catch { /* Favorites remain available for this session. */ }
    return false // un-favorited
  } else {
    favs.push(dt)
    favoritesMemory = favs
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favs)) } catch { /* Favorites remain available for this session. */ }
    return true // favorited
  }
}

export function isFavorite(name: string): boolean {
  return getFavorites().some(f => f.name === name)
}
