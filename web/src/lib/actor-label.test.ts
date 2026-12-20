import { describe, expect, it } from 'vitest'
import { actorDisplayName } from './actor-label'

describe('actorDisplayName', () => {
  it('translates the Engine workflow service identity into staff language', () => {
    expect(actorDisplayName('undakit-workflow-runtime')).toBe('Undakit automation')
  })

  it('keeps human actor names and hides missing system identities', () => {
    expect(actorDisplayName('joseph.kariuki')).toBe('joseph.kariuki')
    expect(actorDisplayName()).toBeUndefined()
  })
})
