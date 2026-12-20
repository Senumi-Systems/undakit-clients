import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { avatarInitials, avatarTint } from './avatar-model'
import { Avatar, AvatarStack } from './avatar'

describe('avatarInitials', () => {
  it.each([
    ['first and last word', 'Grace Wanjiku', 'GW'],
    ['three words use first and last', 'Mary Ann Smith', 'MS'],
    ['one word gives one letter', 'Asena', 'A'],
    ['separators split words', 'asena.test', 'AT'],
    ['lowercase is uppercased', 'ada lovelace', 'AL'],
    ['empty gives U', '', 'U'],
  ])('%s', (_label, name, expected) => {
    expect(avatarInitials(name)).toBe(expected)
  })
})

describe('avatarTint', () => {
  it('is stable for the same name and stays inside the fixed set', () => {
    const tint = avatarTint('Grace Wanjiku')
    expect(avatarTint('Grace Wanjiku')).toBe(tint)
    expect(['accent', 'info', 'amber', 'slate']).toContain(tint)
  })
})

describe('Avatar', () => {
  it.each([
    { size: 24 as const, cls: ['size-6', 'text-[9px]'] },
    { size: 32 as const, cls: ['size-8', 'text-xs'] },
    { size: 40 as const, cls: ['size-10', 'text-[15px]'] },
    { size: 56 as const, cls: ['size-14', 'text-[21px]'] },
  ])('size $size', ({ size, cls }) => {
    const html = renderToStaticMarkup(<Avatar name="Grace Wanjiku" size={size} />)
    for (const token of cls) expect(html).toContain(token)
    expect(html).toContain('GW')
  })

  it('is hidden from assistive tech by default and labelled when it stands alone', () => {
    expect(renderToStaticMarkup(<Avatar name="Grace Wanjiku" />)).toContain('aria-hidden="true"')
    const labelled = renderToStaticMarkup(<Avatar name="Grace Wanjiku" labelled presence="online" />)
    expect(labelled).toContain('role="img"')
    expect(labelled).toContain('aria-label="Grace Wanjiku, Online"')
  })

  it('self is always the accent colour; other names keep their hashed tint', () => {
    const other = renderToStaticMarkup(<Avatar name="Grace Wanjiku" />)
    expect(other).toContain('bg-ws-info-tint')
    expect(other).not.toContain('bg-ws-accent')
    const self = renderToStaticMarkup(<Avatar name="Grace Wanjiku" self />)
    expect(self).toContain('bg-ws-accent text-ws-on-accent')
    expect(self).not.toContain('bg-ws-info-tint')
  })

  it.each([
    { presence: 'online' as const, colour: 'bg-ws-success-ink' },
    { presence: 'away' as const, colour: 'bg-ws-line-strong' },
    { presence: 'offline' as const, colour: 'bg-ws-line-strong' },
  ])('presence $presence uses its dot colour', ({ presence, colour }) => {
    expect(renderToStaticMarkup(<Avatar name="Grace" presence={presence} />)).toContain(colour)
  })
})

describe('AvatarStack', () => {
  it.each([
    { names: ['Amina W', 'Mary A'], shown: 2, more: '' },
    { names: ['Amina W', 'Mary A', 'John K', 'Peter O', 'Sara L'], shown: 3, more: '+2' },
  ])('shows $shown avatars and $more', ({ names, shown, more }) => {
    const html = renderToStaticMarkup(<AvatarStack names={names} />)
    expect(html.match(/rounded-full text-\[11px\]/g)?.length ?? 0).toBe(shown)
    if (more) expect(html).toContain(more)
    expect(html).toContain(`aria-label="${names.join(', ')}"`)
  })
})
