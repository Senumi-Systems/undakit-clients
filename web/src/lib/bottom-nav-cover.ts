import { useEffect } from 'react'
import { create } from 'zustand'

const useCoverStore = create<{ covers: number }>(() => ({ covers: 0 }))

/** True while a full-width fixed bar (the register's phone cart bar or cart sheet) sits over the bottom navigation. */
export function useBottomNavCovered(): boolean {
  return useCoverStore((state) => state.covers > 0)
}

/** Declares that the calling component covers the bottom navigation while mounted. The covered
 * links must not stay tab stops or screen reader targets, so the navigation steps aside instead of hiding under the bar. */
export function useCoverBottomNav(): void {
  useEffect(() => {
    useCoverStore.setState((state) => ({ covers: state.covers + 1 }))
    return () => useCoverStore.setState((state) => ({ covers: Math.max(0, state.covers - 1) }))
  }, [])
}
