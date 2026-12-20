import type { ReactNode } from 'react'

/**
 * The end of a list that loads more as the person scrolls: when this marker comes into view, onVisible runs once per
 * view (the caller reads the next page and ignores the call while one is loading). Nothing shows while idle.
 */
export function LoadMore({ onVisible, loading, children }: Readonly<{ onVisible: () => void; loading: boolean; children?: ReactNode }>) {
  return (
    <div
      role="status"
      className="py-2 text-center text-xs text-ws-ink-3"
      ref={(element) => {
        if (!element || typeof IntersectionObserver === 'undefined') return undefined
        const observer = new IntersectionObserver((entries) => {
          if (entries.some((entry) => entry.isIntersecting)) onVisible()
        })
        observer.observe(element)
        return () => { observer.disconnect() }
      }}
    >
      {loading ? 'Loading more' : children}
    </div>
  )
}
