import {useEffect} from 'react'
import {loadRuntimeConfig} from '@/lib/runtime-config'
import {Loader2} from 'lucide-react'

function cloudSignupURL() {
  const runtime = loadRuntimeConfig()
  const localCloudWeb = ['localhost', '127.0.0.1'].includes(window.location.hostname)
    ? 'http://localhost:5176'
    : ''
  const configured = runtime.cloudWebBaseUrl || import.meta.env.VITE_CLOUD_WEB_URL || localCloudWeb
  if (!configured?.trim()) return null
  const base = configured.trim().replace(/\/$/, '')
  return `${base}/signup`
}

export default function SignupPage() {
  const target = cloudSignupURL()
  useEffect(() => {
    if (target) window.location.replace(target)
  }, [target])

  return <main className="grid min-h-svh place-items-center bg-background px-6 text-foreground">
    <section className="w-full max-w-md rounded-xl border bg-card p-7 text-center shadow-sm">
      {target ? <Loader2 className="mx-auto h-6 w-6 animate-spin text-brand" aria-label="Opening Undakit Cloud"/> : <div className="mx-auto grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">i</div>}
      <h1 className="mt-4 text-xl font-semibold">{target ? 'Opening Undakit Cloud' : 'Create your account in Undakit Cloud'}</h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">{target ? 'Undakit Cloud securely creates your account and workspace.' : 'Account creation is managed by Undakit Cloud. This workspace needs a Cloud web address configured before signup can continue.'}</p>
      {target && <a className="mt-5 inline-flex text-sm font-medium text-brand underline-offset-4 hover:underline" href={target}>Continue to Undakit Cloud</a>}
    </section>
  </main>
}
