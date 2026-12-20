import { describe, expect, it } from 'vitest'
import { currentSettingsSection, groupSettingsSections, settingsSections, visibleSettingsSections } from './settings-sections'

describe('visibleSettingsSections', () => {
  it('hides capability-gated sections such as AI agents when the Engine does not advertise them', () => {
    const names = visibleSettingsSections([]).map((section) => section.name)
    expect(names).toContain('overview')
    expect(names).not.toContain('agents')
    expect(names).not.toContain('permissions')
  })

  it('lists API Docs as an external section, so Settings still reaches it without a sidebar row', () => {
    const section = visibleSettingsSections([]).find((item) => item.name === 'api-docs')
    expect(section).toMatchObject({ label: 'API Docs', to: '/api/v1/swagger-ui', external: true })
  })

  it('shows AI agents when navigation advertises the agents capability', () => {
    const names = visibleSettingsSections(['agents', 'permissions']).map((section) => section.name)
    expect(names).toEqual(expect.arrayContaining(['overview', 'agents', 'permissions']))
  })
})

describe('settings list groups', () => {
  it('every section belongs to a drawn group, and the groups keep the drawn order', () => {
    const groups = groupSettingsSections(settingsSections)
    expect(groups.map((group) => group.label)).toEqual(['Workspace', 'Account', 'Data', 'Assistant'])
    expect(groups.flatMap((group) => group.sections)).toHaveLength(settingsSections.length)
  })

  it('leaves out a group with no visible section', () => {
    const groups = groupSettingsSections(visibleSettingsSections([]))
    expect(groups.map((group) => group.label)).not.toContain('Assistant')
    expect(groups.find((group) => group.label === 'Workspace')?.sections.map((section) => section.name)).toContain('overview')
  })
})


describe('section descriptions', () => {
  it('every workspace section has one plain description, and the overview is called General', () => {
    const pages = settingsSections.filter((section) => !section.external)
    for (const section of pages) expect(section.description, section.name).toMatch(/^[^\n]+\.$/)
    expect(settingsSections.find((section) => section.name === 'overview')?.label).toBe('General')
  })
})

describe('currentSettingsSection', () => {
  it('finds the section for its page and any child path, and General for the settings root only', () => {
    expect(currentSettingsSection('/workspace/settings')?.name).toBe('overview')
    expect(currentSettingsSection('/workspace/admin/doctypes/Customer')?.name).toBe('doctypes')
    expect(currentSettingsSection('/workspace/settings/extra')).toBeUndefined()
  })
})
