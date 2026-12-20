import { describe, expect, it } from 'vitest'
import { FileText, Settings, ShoppingCart, Truck } from 'lucide-react'
import { catalogNavigationModules, doctypePageIcon, pagesBesideRegister, groupModulesByDisplayLabel, moduleRegisterEntries, humanizeIdentifier, isDistinctWorkflowScreen, moduleDisplayLabel, moduleIcon, registerEntryIcon, screenDisplayLabel, sidebarDoctypes, splitSettingsOnlyModules } from './module-navigation'
import type { ModuleGroup } from '@/types/api'

describe('sidebar rows follow the configured order', () => {
  it.each([
    ['sort_order first, then the order the Engine sent', [{ name: 'Zeta' }, { name: 'Alpha' }, { name: 'Mid', sort_order: 1 }, { name: 'Beta', sort_order: 0 }], ['Beta', 'Mid', 'Zeta', 'Alpha']],
    ['no sort_order: the Engine order, not alphabetical', [{ name: 'Sale' }, { name: 'Customer' }], ['Sale', 'Customer']],
  ])('%s', (_name, doctypes, expected) => {
    const module = { module: 'Sales', label: 'Sales', doctypes: doctypes.map((doctype) => ({ resource_name: doctype.name, label: doctype.name, is_child: false, ...doctype })) } as ModuleGroup
    expect(sidebarDoctypes(module).map((doctype) => doctype.name)).toEqual(expected)
  })
})

describe('register row icon', () => {
  it.each([
    ['the configured view icon', { icon: 'truck' }, Truck],
    ['the cart when the view has no icon', {}, ShoppingCart],
  ])('uses %s', (_name, extra, expected) => {
    expect(registerEntryIcon({ label: 'Sell', ...extra })).toBe(expected)
  })

  it('carries the view icon onto the module register entry', () => {
    const modules = [{ module: 'POS', label: 'POS', doctypes: [] }] as ModuleGroup[]
    const view = { name: 'Sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS', icon: 'truck' }
    expect(moduleRegisterEntries(modules, [view]).get('POS')?.icon).toBe('truck')
  })
})

describe('module navigation labels', () => {
  it('uses clearer display labels for the fragmented retail POS modules', () => {
    expect(moduleDisplayLabel('Retail Pos')).toBe('POS')
    expect(moduleDisplayLabel('Retail POS and Store Operations')).toBe('POS')
    expect(moduleDisplayLabel('Retail POS Finance')).toBe('Finance')
    expect(moduleDisplayLabel('Integrations')).toBe('Connections')
  })

  it('merges duplicate display areas while preserving their source modules and records', () => {
    const modules = [
      { module: 'Retail Pos', label: 'Retail Pos', doctypes: [{ name: 'Product', resource_name: 'Product', label: 'Product', is_child: false }] },
      { module: 'Retail POS and Store Operations', label: 'Retail POS and Store Operations', doctypes: [{ name: 'Sale', resource_name: 'Sale', label: 'Sale', is_child: false }] },
    ] satisfies ModuleGroup[]

    const groups = groupModulesByDisplayLabel(modules)
    expect(groups).toHaveLength(1)
    expect(groups[0].label).toBe('POS')
    expect(groups[0].modules.map((module) => module.module)).toEqual(['Retail Pos', 'Retail POS and Store Operations'])
    expect(groups[0].doctypes.map((doctype) => doctype.name)).toEqual(['Product', 'Sale'])
  })

  it('uses short familiar groups for long template area names', () => {
    expect(moduleDisplayLabel('Inventory and Warehouse')).toBe('Inventory')
    expect(moduleDisplayLabel('Human Resources and Employee Lifecycle')).toBe('People')
    expect(moduleDisplayLabel('Purchasing and Supplier Management')).toBe('Purchasing')
    expect(moduleDisplayLabel('Professional Services and Timesheets')).toBe('Projects')
    expect(moduleDisplayLabel('Restaurant and Food Service')).toBe('Restaurant')
  })

  it('humanizes generated identifiers and keeps personal work in a familiar area', () => {
    expect(humanizeIdentifier('IncomeSource')).toBe('Income Source')
    expect(humanizeIdentifier('HTTPImportJob')).toBe('HTTP Import Job')
    expect(moduleDisplayLabel('OurHouseholdBudgetTrack')).toBe('Home')
  })

  it('keeps every published template module label within a compact sidebar width', () => {
    const labels = [
      'Agriculture', 'Agriculture and Farm Operations', 'Airtime', 'Budgeting',
      'Budgeting and Management Reporting', 'Cake Accounts', 'Clinic',
      'Clinic and Practice Management', 'Construction', 'Construction and Site Projects',
      'Contracts', 'CRM', 'Customer Helpdesk', 'Customer Success',
      'Customer Success and Renewals', 'Document and Knowledge Management', 'Documents',
      'E-commerce and Order Fulfillment', 'Ecommerce', 'Events', 'Events and Ticketing',
      'Expense', 'Expense and Reimbursement', 'Field Service', 'Fieldwork', 'Finance',
      'Fleet', 'Fleet and Transport', 'Help Desk', 'Hotel', 'Hotel and Guest Operations',
      'HR', 'Human Resources and Employee Lifecycle', 'Integrations', 'Internal Requests',
      'Internal Requests and Approvals', 'Inventory', 'Inventory and Warehouse', 'Invoicing',
      'Kiosk', 'Learning', 'Logistics', 'Logistics and Last-Mile Delivery', 'Loyalty',
      'Maintenance', 'Maintenance and Asset Service', 'Manufacturing', 'Marketing',
      'Marketing Campaigns', 'Membership', 'Membership and Association Management',
      'Microfinance and SACCO', 'NGO and Grant Management', 'Ngo', 'Payroll',
      'Payroll Inputs and Compliance', 'Pharmacy', 'Pharmacy and Medical Inventory',
      'Procurement', 'Professional Services', 'Professional Services and Timesheets',
      'Project Delivery', 'Projects', 'Property Management', 'Property and Rental Management',
      'Purchasing', 'Purchasing and Supplier Management', 'Quality', 'Quality Management',
      'Recruitment', 'Recruitment and Applicant Tracking', 'Restaurant',
      'Restaurant and Food Service', 'Retail POS Finance', 'Retail POS and Store Operations',
      'Retail Pos', 'Sales', 'SACCO', 'School', 'School Administration',
      'Small Business', 'Small Business Operations', 'Subscription and Recurring Services',
      'Subscriptions', 'Tasks', 'Website', 'Wholesale',
    ]
    expect(labels.map(moduleDisplayLabel).filter((label) => label.length > 13)).toEqual([])
  })

  it('turns generated route slugs into readable screen names but preserves custom labels', () => {
    expect(screenDisplayLabel('grid-check-item-detail', 'grid-check-item-detail', '/grid-check-item-detail'))
      .toBe('Grid Check Item Detail')
    expect(screenDisplayLabel('Stock at a glance', 'stock-summary', '/stock-summary'))
      .toBe('Stock at a glance')
  })

  it('keeps plain table duplicates out of screen navigation but retains custom workflows', () => {
    expect(isDistinctWorkflowScreen({ status: 'active', purpose: 'record_list' })).toBe(false)
    expect(isDistinctWorkflowScreen({ status: 'active', purpose: 'table_view' })).toBe(false)
    expect(isDistinctWorkflowScreen({ status: 'draft', purpose: 'workflow' })).toBe(true)
    expect(isDistinctWorkflowScreen({ status: 'retired', purpose: 'workflow' })).toBe(false)
    // Older Engine versions omit purpose. Keep those screens visible until the
    // server can classify them instead of silently removing existing routes.
    expect(isDistinctWorkflowScreen({ status: 'active' })).toBe(true)
  })
})

describe('catalog-scoped navigation', () => {
  const nav = (module: string, names: string[]) => ({ module, label: module, doctypes: names.map((name) => ({ name, resource_name: name, label: name, is_child: false })) })
  const ownership = new Map([['Journal Entry', { module_owner_id: 'accounting' }], ['Payslip', { module_owner_id: 'payroll.core' }]])

  it('shows owner-controlled records only when the actor catalog includes their module', () => {
    const modules = [nav('Accounting', ['Journal Entry', 'Chart Of Account']), nav('Payroll', ['Payslip']), nav('Sales', ['Customer'])]
    expect(catalogNavigationModules(modules, ['Accounting'], ownership).map((module) => [module.module, module.doctypes.map((doctype) => doctype.name)])).toEqual([
      ['Accounting', ['Journal Entry', 'Chart Of Account']],
      ['Sales', ['Customer']],
    ])
    expect(catalogNavigationModules(modules, ['payroll.core', 'accounting'], ownership)).toHaveLength(3)
  })

  it('gathers settings-only modules into one settings group', () => {
    const { work, settings } = splitSettingsOnlyModules([nav('Sales', ['Customer', 'Sales Settings']), nav('HR', ['HR Settings']), nav('Payroll', ['Payroll Settings'])])
    expect(work.map((module) => module.module)).toEqual(['Sales'])
    expect(settings.map((doctype) => doctype.name)).toEqual(['HR Settings', 'Payroll Settings'])
    expect(sidebarDoctypes(work[0]).map((doctype) => doctype.name)).toEqual(['Customer'])
  })

  it('derives distinct icons from module names when none is configured', () => {
    const icons = ['Accounting', 'Point of Sale', 'Inventory', 'Purchasing', 'HR', 'Projects'].map((name) => moduleIcon(undefined, name))
    expect(new Set(icons).size).toBe(icons.length)
    expect(moduleIcon('truck', 'Accounting')).toBe(moduleIcon('truck'))
  })
})

describe('module register entry', () => {
  const module = (name: string, doctypes: string[]) => ({ module: name, label: name, doctypes: doctypes.map((doctype) => ({ name: doctype, resource_name: doctype, label: doctype, is_child: false })) })
  const modules = [module('POS', ['Sale', 'Shift']), module('Inventory', ['Item'])]
  const sell = { name: 'Sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS' }
  const page = { name: 'Sell', route: '/sell', layout: 'register', label: 'Sell', module: 'tenant.pos', status: 'active' }

  it('makes the register view the primary entry of the module that declares it', () => {
    const entries = moduleRegisterEntries(modules, [sell])
    expect(entries.get('POS')).toEqual({ label: 'Sell', route: '/workspace/sell', module: 'POS' })
    expect(entries.has('Inventory')).toBe(false)
  })

  it('keeps the old landing behaviour for modules without a register screen', () => {
    expect(moduleRegisterEntries(modules, [{ ...sell, type: 'dashboard' }]).size).toBe(0)
    expect(moduleRegisterEntries(modules, [], [{ ...page, layout: 'grid' }]).size).toBe(0)
    expect(moduleRegisterEntries(modules)).toEqual(new Map())
  })

  it('finds a register from the page manifest list, matching the engine tenant package prefix', () => {
    expect(moduleRegisterEntries(modules, [], [page]).get('POS')?.route).toBe('/workspace/sell')
    expect(moduleRegisterEntries(modules, [], [{ ...page, status: 'retired' }]).size).toBe(0)
  })

  it('only offers a register for modules the actor catalog still allows', () => {
    const allowed = catalogNavigationModules(modules, ['inventory'], new Map([['Sale', { module_owner_id: 'pos.core' }], ['Shift', { module_owner_id: 'pos.core' }]]))
    expect(moduleRegisterEntries(allowed, [sell]).size).toBe(0)
  })
})

describe('module icon names from the design', () => {
  it.each([
    ['receipt', 'receipt'],
    ['arrow-left-right', 'move'],
    ['move', 'move'],
    ['flag', 'flag'],
    ['users', 'users'],
    ['user', 'user'],
    ['package', 'box'],
    ['box', 'box'],
    ['shopping-cart', 'cart'],
    ['cart', 'cart'],
    ['plus', 'plus'],
    ['file-text', 'doc'],
    ['file', 'doc'],
    ['calendar', 'cal'],
    ['chart-bar', 'chart'],
    ['chart', 'chart'],
  ])('maps the explicit icon %s to the design icon %s', (icon, name) => {
    expect(moduleIcon(icon, 'Unrelated Name')).toBe(name)
  })

  it.each([
    ['wallet has no design equivalent: lucide', 'wallet', 'Accounting', 'Wallet'],
    ['explicit truck beats a retail name guess', 'truck', 'Retail POS', 'Truck'],
    ['an inherited object key is not an icon', 'constructor', 'Accounting', 'Landmark'],
  ])('%s', async (_label, icon, name, component) => {
    const lucide = await import('lucide-react')
    expect(moduleIcon(icon, name)).toBe(lucide[component as keyof typeof lucide])
  })

  it('a camel-case explicit name is normalised to its design icon', () => {
    expect(moduleIcon('arrowLeftRight', 'Accounting')).toBe('move')
  })
})

describe('record type rows beside a register', () => {
  it.each([
    ['same label as the register: hidden', [{ name: 'Customer', label: 'Customer' }], { label: 'customer' }, []],
    ['different label: kept', [{ name: 'Customer', label: 'Customer' }, { name: 'Invoice' }], { label: 'Register' }, ['Customer', 'Invoice']],
    ['no register: all kept', [{ name: 'Customer', label: 'Customer' }], undefined, ['Customer']],
  ])('%s', (_name, pages, register, expected) => {
    expect(pagesBesideRegister(pages, register).map((page) => page.name)).toEqual(expected)
  })
})

describe('record type page icon', () => {
  it.each([
    ['no icon: neutral page, not the module icon', undefined, 'Invoice', FileText],
    ['no icon, settings record: the gear', undefined, 'Tax Settings', Settings],
    ['configured icon wins', 'truck', 'Invoice', Truck],
    ['configured design icon: the receipt', 'receipt', 'Invoice', 'receipt'],
  ])('%s', (_name, icon, label, expected) => {
    expect(doctypePageIcon(icon, label)).toBe(expected)
  })
})
