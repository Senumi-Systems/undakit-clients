import { lazy } from 'react'
import { Navigate } from '@tanstack/react-router'

let workspaceDashboardPromise: ReturnType<typeof loadWorkspaceDashboard> | undefined

function loadWorkspaceDashboard() {
  return import('@/routes/workspace/index')
}

function getWorkspaceDashboard() {
  workspaceDashboardPromise ??= loadWorkspaceDashboard()
  return workspaceDashboardPromise
}

const WorkspaceDashboardPage = lazy(getWorkspaceDashboard)

/** Start downloading the common home route while the session is being checked. */
export function preloadWorkspaceHome() {
  return getWorkspaceDashboard()
}

/** Workspace home. Module choice happens at onboarding in the Cloud picker, so an empty workspace gets the normal home page. */
export function WorkspaceHomeRoute() {
  return <WorkspaceDashboardPage />
}

/** The assistant-led setup conversation was retired with its Cloud API; old links open the workspace home. */
export function WorkspaceOnboardingRoute() {
  return <Navigate to="/workspace" replace />
}
