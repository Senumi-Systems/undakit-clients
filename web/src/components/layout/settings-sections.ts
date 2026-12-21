/** The left list's headings, in drawn order. */
export const SETTINGS_GROUPS = ['Workspace', 'Account', 'Data', 'Assistant'] as const
export type SettingsGroup = (typeof SETTINGS_GROUPS)[number]

/**
 * `external` sections open outside the workspace (the Engine's API reference) in a new tab. `group` places the section in the settings list.
 * `description` is the one plain sentence the section header shows under its label. External sections have none.
 * `capability` names the admin capability that shows the entry when it is not the section's own name.
 */
export interface SettingsSection {
  name: string
  label: string
  to: string
  group: SettingsGroup
  description?: string
  always?: boolean
  external?: boolean
  capability?: string
}

export const settingsSections: ReadonlyArray<SettingsSection> = [
  { name: 'overview', label: 'General', to: '/workspace/settings', group: 'Workspace', description: 'Name, colours and currency people see across the workspace.' },
  { name: 'doctypes', label: 'Tables', to: '/workspace/admin/doctypes', group: 'Data', description: 'Record types and their fields.' },
  { name: 'print-formats', label: 'Document templates', to: '/workspace/admin/print-formats', group: 'Data', capability: 'doctypes', description: 'Create branded documents and Word exports from records.' },
  { name: 'permissions', label: 'Access', to: '/workspace/admin/permissions', group: 'Workspace', description: 'Roles, and what each can see and change.' },
  { name: 'agents', label: 'AI agents', to: '/workspace/agents', group: 'Assistant', description: 'Which roles and tables an assistant can use.' },
  // Owner only: the page sits under admin, and it shows with the AI agents capability.
  { name: 'assistant', label: 'Autonomy and activity', to: '/workspace/admin/assistant', group: 'Assistant', capability: 'agents', description: 'What the assistant may do on its own, and what it has done.' },
  { name: 'automations', label: 'Automations', to: '/workspace/admin/automations', group: 'Workspace', description: 'What happens when a record is created or changed.' },
  { name: 'versions', label: 'Change history', to: '/workspace/admin/versions', group: 'Workspace', description: 'Every change to tables and setup, with restore.' },
  { name: 'users', label: 'Team', to: '/workspace/admin/users', group: 'Workspace', description: 'Who can sign in, and invitations.' },
  { name: 'scripts', label: 'Scripts', to: '/workspace/admin/scripts', group: 'Workspace', description: 'Code that runs when records are saved or deleted.' },
  { name: 'extensions', label: 'Integrations', to: '/workspace/admin/extensions', group: 'Account', description: 'Outside services connected to this workspace.' },
  { name: 'marketplace', label: 'Templates', to: '/workspace/admin/marketplace', group: 'Account', always: true, description: 'Add modules for your kind of business.' },
  { name: 'secrets', label: 'Integration credentials', to: '/workspace/admin/secrets', group: 'Account', description: 'Keys for AI providers and other services.' },
  { name: 'page-manifests', label: 'Pages', to: '/workspace/admin/page-manifests', group: 'Workspace', description: 'Custom screens such as the register.' },
  // The settings page is administrator-only (AdminAccessGate), so the entry needs no capability of its own.
  { name: 'api-docs', label: 'API Docs', to: '/api/v1/swagger-ui', group: 'Data', always: true, external: true },
] as const

export function visibleSettingsSections(capabilities: readonly string[]) {
  return settingsSections.filter((section) => section.name === 'overview' || section.always || capabilities.includes(section.capability ?? section.name))
}

/** The section whose page is open at this path, with the same matching the list uses. */
export function currentSettingsSection(pathname: string): SettingsSection | undefined {
  return settingsSections.find((section) => (section.name === 'overview'
    ? pathname === section.to
    : pathname === section.to || pathname.startsWith(`${section.to}/`)))
}

export function isSettingsTabPath(pathname: string) {
  return settingsSections.some((section) =>
    pathname === section.to || pathname.startsWith(`${section.to}/`),
  )
}

/** The sections of each group that has any, in drawn order. */
export function groupSettingsSections<T extends { group: SettingsGroup }>(sections: readonly T[]): { label: SettingsGroup; sections: T[] }[] {
  return SETTINGS_GROUPS
    .map((label) => ({ label, sections: sections.filter((section) => section.group === label) }))
    .filter((group) => group.sections.length > 0)
}
