import { api } from './client'

export interface ModelProposal {
  id: string
  tenant_id: string
  organization_name: string
  primary_workflow: string
  doctypes: string[]
  users_roles: string[]
  approval_rules: string[]
  package_ids: string[]
  revision: number
  state: string
}

export function createModelProposal(proposal: Partial<ModelProposal>) {
  return api.post<ModelProposal>('/api/cloud/model-proposals', proposal)
}

export function fetchModelProposal(id: string) {
  return api.get<ModelProposal>(`/api/cloud/model-proposals/${encodeURIComponent(id)}`)
}

export function transitionModelProposal(id: string, action: 'submit' | 'transform' | 'ready' | 'validate' | 'approve' | 'implement' | 'activate' | 'rollback' | 'reject') {
  return api.post<ModelProposal>(`/api/cloud/model-proposals/${encodeURIComponent(id)}/${action}`)
}
