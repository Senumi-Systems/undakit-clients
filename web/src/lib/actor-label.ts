/** Keep Engine service identities understandable in staff facing history. */
export function actorDisplayName(actorID?: string): string | undefined {
  if (!actorID) return undefined
  if (actorID === 'undakit-workflow-runtime') return 'Undakit automation'
  return actorID
}
