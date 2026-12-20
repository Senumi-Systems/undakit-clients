// Pure helpers for Avatar: initials and a stable tint per name. Kept apart from the component file.

export type AvatarTint = 'accent' | 'info' | 'amber' | 'slate'

const tints: readonly AvatarTint[] = ['accent', 'info', 'amber', 'slate']

// First and last word, uppercased. One word gives one letter. Empty input gives U.
export function avatarInitials(name: string): string {
  const words = name.split(/[\s._+-]+/).filter(Boolean)
  if (words.length === 0) return 'U'
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? '') : ''
  return `${first}${last}`.toLocaleUpperCase()
}

// The same name always gets the same tint, so a person keeps their colour across screens.
export function avatarTint(name: string): AvatarTint {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return tints[hash % tints.length] ?? 'accent'
}
