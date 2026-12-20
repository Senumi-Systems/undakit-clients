export function LogoMark({ size = 24, accentColor = '#6495ED' }: { size?: number; accentColor?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="32" height="32" rx="8" fill="#101319" />
      <rect x="6" y="6" width="8" height="8" rx="2" fill={accentColor} />
      <rect x="18" y="6" width="8" height="8" rx="2" fill="#B8CCFF" />
      <rect x="6" y="18" width="8" height="8" rx="2" fill="#B8CCFF" />
      <rect x="18" y="18" width="8" height="8" rx="2" fill={accentColor} />
    </svg>
  )
}
