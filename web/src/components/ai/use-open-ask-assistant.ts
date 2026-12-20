import { useRouterState } from '@tanstack/react-router'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { pathWithInsightsView } from '@/lib/insights-view'

/** Opens Ask Assistant on the page the person is on. Ctrl or Command with J does the same (see AskAssistantHost). */
export function useOpenAskAssistant() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const openAskAssistant = useAskAssistantStore((state) => state.openAskAssistant)
  return () => openAskAssistant({ pathname: pathWithInsightsView(pathname) })
}
