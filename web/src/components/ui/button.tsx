import type { ButtonProps as PrimitiveButtonProps } from './primitives'
import { Button as PrimitiveButton } from './primitives'

// Shadcn-era names kept for existing callers. Variants and sizes map onto the design book (see primitives.tsx).
type LegacyVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'link'
type LegacySize = 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-lg' | 'icon-sm'

export interface ButtonProps extends Omit<PrimitiveButtonProps, 'variant' | 'size'> {
  variant?: PrimitiveButtonProps['variant'] | LegacyVariant
  size?: LegacySize | PrimitiveButtonProps['size']
}

function Button({ variant = 'default', size = 'default', ...props }: ButtonProps) {
  const mappedVariant = variant === 'link' ? 'quiet' : variant
  const mappedSize = size === 'xs' ? 'sm' : size === 'lg' ? 'default' : size === 'icon-sm' ? 'icon' : size
  return <PrimitiveButton variant={mappedVariant} size={mappedSize} {...props} />
}

export { Button }
