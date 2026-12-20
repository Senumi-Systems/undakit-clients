import { DesignIcon } from '@/components/ui/design-icon'
import type { NavIcon } from './module-navigation'

/** Draws a navigation icon at the given size: a design icon by name, or a lucide component. */
export function NavGlyph({ icon, size, className }: { icon: NavIcon; size: number; className?: string }) {
  if (typeof icon === 'string') return <DesignIcon name={icon} size={size} className={className} />
  const Icon = icon
  return <Icon size={size} className={className} aria-hidden="true" />
}
