import { Badge as PrimitiveBadge, type BadgeTone } from './primitives'
import type { HTMLAttributes } from 'react'

type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'ghost' | 'link'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant
  tone?: BadgeTone
  dot?: boolean
}

function Badge(props: BadgeProps) {
  return <PrimitiveBadge {...props} />
}

export { Badge }
