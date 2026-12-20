import type { NavigationConfig } from '@/types/api'

/** Building the workspace creates tables and access rules, so only users the Engine lets administer DocTypes get the setup flow. The Engine decides (`admin_capabilities`); Studio never checks role names. */
export function canBuildWorkspace(navigation: Pick<NavigationConfig, 'admin_capabilities'> | undefined): boolean {
  return navigation?.admin_capabilities?.includes('doctypes') ?? false
}
