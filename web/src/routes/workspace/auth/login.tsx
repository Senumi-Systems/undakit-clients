import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { LogoMark } from '@/components/ui/LogoMark'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuthStore } from '@/lib/auth-store'
import { CloudSignInForm } from '@/components/cloud-sign-in-form'
import { LoginForm, SignInProviderLinks } from '@/components/login-form'
import { getSitePrefix, sitePath } from '@/lib/basepath'
import { UndakitApiError } from '@/lib/api/client'
import * as authApi from '@/lib/api/auth'
import { tenantAssetUrl, useTenantExperience } from '@/lib/tenant-experience'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { authReturnTo } from '@/lib/auth-return-to'
import { cloudSignUpUrl, externalSignInLinks } from '@/lib/sign-in-providers'

const GENERIC_SITE_LABEL = 'your workspace'
const FALLBACK_COPY = 'Your records, approvals and daily work.'

/** The Engine answers an unknown site with `{"error":"site_not_found"}`; the shared client keeps that word as the message. */
function isWorkspaceMissing(error: unknown): boolean {
  return error instanceof UndakitApiError && error.status === 404 && (error.code === 'site_not_found' || error.message === 'site_not_found')
}

function detectSiteLabel(): string {
  if (typeof window === 'undefined') return GENERIC_SITE_LABEL
  const pathMatch = window.location.pathname.match(/^\/s\/([^/]+)/)
  if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1])
  const cookieMatch = document.cookie.match(/(?:^|;\s*)undakit_site=([^;]+)/)
  if (cookieMatch?.[1]) return decodeURIComponent(cookieMatch[1])
  const host = window.location.hostname
  if (!host || host === 'localhost' || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) return GENERIC_SITE_LABEL
  const first = host.split('.')[0]
  if (!first || first === 'app') return GENERIC_SITE_LABEL
  return first
}

/** Logo, then the workspace name when there is one. Only the states that know the workspace pass a name. */
function WorkspaceBrand({ name, logoUrl, primaryColor }: { name?: string; logoUrl?: string; primaryColor?: string }) {
  const logo = tenantAssetUrl(logoUrl)
  return (
    <div className="flex items-center gap-2">
      {logo ? <img src={logo} alt="" className="max-h-7 max-w-36 object-contain" /> : <LogoMark size={28} accentColor={primaryColor} />}
      {name ? <span className="text-sm font-semibold text-ws-ink">{name}</span> : null}
    </div>
  )
}

/** One centred column on the workspace background. Every sign-in state uses it. */
function SignInShell({ brand, icon, status, children }: { brand: ReactNode; icon?: ReactNode; status?: string; children: ReactNode }) {
  return (
    <main className="flex min-h-svh items-center justify-center bg-ws-surface px-4 py-10">
      <div role={status ? 'status' : undefined} aria-label={status} className="flex w-full max-w-[360px] flex-col items-center gap-3 text-center">
        {brand}
        {icon}
        {children}
      </div>
    </main>
  )
}

function CheckingSkeleton() {
  return (
    <SignInShell brand={<WorkspaceBrand />} status="Checking your workspace…">
      <Skeleton className="mt-2 h-6 w-44" />
      <Skeleton className="h-4 w-60" />
      <div className="mt-3 flex w-full flex-col gap-4 text-left">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </div>
    </SignInShell>
  )
}

function OrDivider() {
  return (
    <div className="flex w-full items-center gap-3 text-xs text-ws-ink-3" aria-hidden="true">
      <span className="h-px flex-1 bg-ws-line" />
      or
      <span className="h-px flex-1 bg-ws-line" />
    </div>
  )
}

export default function LoginPage() {
  const magicTokenHandled = useRef(false)
  const [siteLabel] = useState(() => detectSiteLabel())
  const { verifyMagicLink } = useAuthStore()
  const experience = useTenantExperience()

  const magicToken = useMemo(() => {
    if (typeof window === 'undefined') return ''
    return new URLSearchParams(window.location.search).get('magic_token') || ''
  }, [])
  const [isVerifyingToken, setIsVerifyingToken] = useState(() => Boolean(magicToken))
  const returnTo = useMemo(() => {
    if (typeof window === 'undefined') return authReturnTo(null)
    return authReturnTo(new URLSearchParams(window.location.search).get('returnTo'))
  }, [])
  const providers = useAuthStore((state) => state.providers)
  const cloudWebBaseUrl = useMemo(() => loadRuntimeConfig().cloudWebBaseUrl || import.meta.env.VITE_CLOUD_WEB_URL, [])
  const externalLinks = useMemo(
    () => externalSignInLinks(providers, { cloudWebBaseUrl, returnTo }),
    [providers, cloudWebBaseUrl, returnTo],
  )
  const signUpUrl = useMemo(() => cloudSignUpUrl(cloudWebBaseUrl), [cloudWebBaseUrl])
  const sitePrefix = useMemo(() => getSitePrefix(), [])
  // The store swallows discovery errors, so the page asks directly to learn whether the workspace exists.
  const discovery = useQuery({ queryKey: ['auth', 'discovery', sitePrefix], queryFn: () => authApi.fetchDiscovery(), retry: false })
  const workspaceMissing = isWorkspaceMissing(discovery.error)
  const [assistantOpen, setAssistantOpen] = useState(false)
  // A raw site id is never shown as the name: only the tenant's app name is.
  const workspaceName = experience.branding.app_name?.trim() || ''
  const copyLine = experience.copy.login_description?.trim() || FALLBACK_COPY

  useEffect(() => {
    if (!magicToken || magicTokenHandled.current) return
    magicTokenHandled.current = true
    void (async () => {
      try {
        await verifyMagicLink(magicToken)
        window.location.href = sitePath(returnTo)
      } catch {
        // Token invalid, stay on login
      } finally {
        setIsVerifyingToken(false)
      }
    })()
  }, [magicToken, returnTo, verifyMagicLink])

  if (isVerifyingToken) {
    const opening = workspaceName || 'your workspace'
    return (
      <SignInShell
        brand={<WorkspaceBrand name={workspaceName || undefined} logoUrl={experience.branding.logo_url} primaryColor={experience.branding.primary_color} />}
        icon={<span className="grid size-8 place-items-center text-ws-ink-3"><Loader2 className="size-7 animate-spin" aria-hidden="true" /></span>}
        status={`Opening ${opening}…`}
      >
        <h1 className="text-[20px] font-bold leading-7 text-ws-ink">Opening {opening}…</h1>
        <p className="text-sm text-ws-ink-2">This should only take a moment.</p>
      </SignInShell>
    )
  }

  if (discovery.isPending) return <CheckingSkeleton />

  // Unknown workspace: the Assistant form with a "not found" title. The workspace form is never shown.
  if (workspaceMissing && sitePrefix) {
    return (
      <SignInShell brand={<WorkspaceBrand />}>
        <CloudSignInForm
          heading="page"
          title={`We couldn’t find “${siteLabel}”`}
          description="Sign in and we’ll open the workspace you belong to."
          returnTo={returnTo}
        />
      </SignInShell>
    )
  }

  if (workspaceMissing) {
    return (
      <SignInShell brand={<WorkspaceBrand />}>
        <CloudSignInForm
          heading="page"
          title="Sign in to Assistant"
          description="Use your Assistant account. We’ll open your workspace."
          returnTo={returnTo}
        />
      </SignInShell>
    )
  }

  // Known workspace: the workspace form first, then the secondary ways in, then the sign-up link.
  const assistantButton = !cloudWebBaseUrl
  const showDivider = externalLinks.length > 0 || assistantButton
  return (
    <SignInShell brand={<WorkspaceBrand name={workspaceName || undefined} logoUrl={experience.branding.logo_url} primaryColor={experience.branding.primary_color} />}>
      <h1 className="text-[20px] font-bold leading-7 text-ws-ink">{workspaceName ? `Sign in to ${workspaceName}` : 'Sign in to your workspace'}</h1>
      <p className="text-sm text-ws-ink-2">{copyLine}</p>
      <LoginForm onSuccess={() => { window.location.href = sitePath(returnTo) }} />
      {showDivider ? <OrDivider /> : null}
      <SignInProviderLinks links={externalLinks} />
      {assistantButton && (assistantOpen ? (
        <CloudSignInForm heading="section" title="Sign in with your Assistant account" returnTo={returnTo} />
      ) : (
        // Without a configured Cloud web address there is no external link, so the Assistant form opens here.
        <Button type="button" variant="secondary" block onClick={() => setAssistantOpen(true)} className="sm:h-9 sm:min-h-9">
          Sign in with your Assistant account
        </Button>
      ))}
      {signUpUrl ? (
        <p className="text-sm text-ws-ink-2">
          Don’t have an account?{' '}
          <a href={signUpUrl} className="font-medium text-ws-ink underline underline-offset-4">Sign up</a>
        </p>
      ) : null}
    </SignInShell>
  )
}
