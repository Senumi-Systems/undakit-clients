import { create } from 'zustand'

/**
 * Product titles by item key, from the register's loaded catalogue. An Engine-only held sale lists its item codes;
 * this lets its lines show the names the register already knows.
 */
interface TillNamesState {
  titles: Record<string, string>
  publish: (titles: Record<string, string>) => void
}

export const useTillNames = create<TillNamesState>((set) => ({
  titles: {},
  publish: (titles) => set({ titles }),
}))
