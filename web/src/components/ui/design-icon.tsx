import { designIconPaths, type DesignIconName } from './design-icons'

// The design's own icon set: a 20x20 outline drawn with currentColor. Size sets the
// rendered width and height; colour comes from the surrounding text colour.
export function DesignIcon({ name, size = 16, className }: { name: DesignIconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={designIconPaths[name]} />
    </svg>
  )
}
