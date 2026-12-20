/** A distinct assistant indicator; the word beside it carries the product name. */
export function AssistantMark() {
  return (
    <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--ws-ink)" />
      <path d="M16 5l2.5 8.5L27 16l-8.5 2.5L16 27l-2.5-8.5L5 16l8.5-2.5L16 5z" fill="var(--ws-accent)" />
      <circle cx="24.5" cy="7.5" r="1.5" fill="var(--ws-paper)" />
    </svg>
  )
}
