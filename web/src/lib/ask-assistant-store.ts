import { create } from 'zustand'

/** The page or record the assistant was opened from. Sent with every request so answers match what the person sees. */
export interface AskAssistantContext {
  pathname?: string
  doctype?: string
  documentName?: string
}

interface AskAssistantState {
  open: boolean
  /** Phone only: the sheet is folded to its status chip. The conversation keeps running. */
  minimised: boolean
  /** Context of the open panel. Entry points set it; the host fills in the current pathname. */
  context: AskAssistantContext
  openAskAssistant: (context?: AskAssistantContext) => void
  minimise: () => void
  close: () => void
}

export const useAskAssistantStore = create<AskAssistantState>()((set) => ({
  open: false,
  minimised: false,
  context: {},
  openAskAssistant: (context = {}) => set({ open: true, minimised: false, context }),
  minimise: () => set({ minimised: true }),
  close: () => set({ open: false, minimised: false }),
}))
