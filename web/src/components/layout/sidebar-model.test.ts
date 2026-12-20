import { describe, expect, it } from 'vitest'
import type { ModuleGroup } from '@/types/api'
import { groupScreensByModule } from './sidebar-model'

const nav = (module: string) => ({ module, label: module, doctypes: [] }) as unknown as ModuleGroup

describe('screen grouping shared by the sidebar and the menu drawer', () => {
  const modules = [nav('Sales'), nav('Inventory')]
  const screen = (name: string, module: string) => ({ name, module })

  it.each([
    ['a screen sits under its own module group', [screen('a', 'Sales')], ['Sales'], []],
    ['a tenant-prefixed module name matches its group', [screen('a', 'tenant.inventory')], ['Inventory'], []],
    ['a screen with no matching group is headless', [screen('a', 'Payroll')], [], ['a']],
    ['screens split between groups and headless', [screen('a', 'Sales'), screen('b', 'Payroll'), screen('c', 'Inventory')], ['Sales', 'Inventory'], ['b']],
  ])('%s', (_label, screens, groupedIn, headless) => {
    const groups = groupScreensByModule(screens, modules)
    expect(groups.headless.map((item) => item.name)).toEqual(headless)
    const placed = modules.filter((module) => groups.inModule(module).length > 0).map((module) => module.module)
    expect(placed).toEqual(groupedIn)
  })
})
