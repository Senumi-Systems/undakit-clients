import { useEffect, useMemo, useRef, useState } from 'react'
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js'
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpRight, Check, ChevronRight, ClipboardList, Copy, CreditCard, Download, Eye, FilePlus2, GripVertical, House, Lightbulb, LogOut, Mail, MessageCircle, MessageSquareText, Plus, Send, Settings2, Smartphone, Sparkles, Store, Trash2, UserRound } from 'lucide-react'
import StorefrontWorkspace from './storefront-workspace'
import AccountWorkspace from './account'
import { engine, EngineError, RESPONSE_DOCTYPE, sitePrefix, type FormResponse, type FormSummary, type Question, type QuestionKind, type WorkspaceUser } from './engine'

const kinds: Array<{ kind: QuestionKind; label: string }> = [
  { kind: 'short_text', label: 'Short answer' }, { kind: 'long_text', label: 'Long answer' }, { kind: 'email', label: 'Email' },
  { kind: 'phone', label: 'Phone number' }, { kind: 'single_choice', label: 'Single choice' }, { kind: 'multi_choice', label: 'Multiple choice' }, { kind: 'rating', label: 'Rating scale' }, { kind: 'nps', label: 'NPS' },
]
const feedbackQuestions: Question[] = [
  { id: 'q1', field: 'overall_rating', label: 'How was your experience with us?', kind: 'rating', required: true },
  { id: 'q2', field: 'recommend_score', label: 'How likely are you to recommend us to a friend?', kind: 'nps', required: true },
  { id: 'q3', field: 'feedback', label: 'What could we do better?', kind: 'long_text', required: false },
]
const onboardingQuestions: Question[] = [
  { id: 'q1', field: 'full_name', label: 'What should we call you?', kind: 'short_text', required: true },
  { id: 'q2', field: 'email', label: 'Your work email', kind: 'email', required: true },
  { id: 'q3', field: 'goal', label: 'What would you like to get done first?', kind: 'single_choice', required: true, options: ['Get set up', 'Invite my team', 'Explore the product'] },
]
const developerFeedbackQuestions: Question[] = [
  { id: 'q1', field: 'feedback_type', label: 'What kind of feedback is this?', kind: 'single_choice', required: true, options: ['Bug report', 'Feature idea', 'Documentation issue', 'Question or support'] },
  { id: 'q2', field: 'product_area', label: 'Which product area is this about?', kind: 'short_text', required: false },
  { id: 'q3', field: 'feedback', label: 'What were you trying to do, and what happened?', kind: 'long_text', required: true },
  { id: 'q4', field: 'expected_result', label: 'What did you expect to happen?', kind: 'long_text', required: false, visible_if: { field: 'feedback_type', equals: 'Bug report' } },
  { id: 'q5', field: 'steps_to_reproduce', label: 'Steps to reproduce (if this is a bug)', kind: 'long_text', required: false, visible_if: { field: 'feedback_type', equals: 'Bug report' } },
  { id: 'q6', field: 'environment', label: 'Browser, operating system, SDK, or version', kind: 'short_text', required: false },
  { id: 'q7', field: 'contact_email', label: 'Email for a follow-up', kind: 'email', required: false },
]
const rsvpQuestions: Question[] = [
  { id: 'q1', field: 'attendance', label: 'Will you attend?', kind: 'single_choice', required: true, options: ['Yes, I’ll be there', 'Maybe', 'Sorry, I can’t make it'] },
  { id: 'q2', field: 'guest_name', label: 'Your name', kind: 'short_text', required: true },
  { id: 'q3', field: 'guest_email', label: 'Email for event updates', kind: 'email', required: true },
  { id: 'q4', field: 'party_size', label: 'How many people are in your party?', kind: 'single_choice', required: true, options: ['1', '2', '3', '4', '5 or more'] },
  { id: 'q5', field: 'dietary_accessibility', label: 'Dietary or accessibility requests', kind: 'long_text', required: false },
  { id: 'q6', field: 'guest_note', label: 'Anything else the host should know?', kind: 'long_text', required: false },
]
const surveyQuestions: Question[] = [
  { id: 'q1', field: 'satisfaction', label: 'How satisfied are you with your experience?', kind: 'single_choice', required: true, options: ['Satisfied', 'Neutral', 'Dissatisfied'] },
  { id: 'q2', field: 'what_worked', label: 'What worked well for you?', kind: 'long_text', required: false, visible_if: { field: 'satisfaction', equals: 'Satisfied' } },
  { id: 'q3', field: 'what_to_improve', label: 'What should we improve?', kind: 'long_text', required: true, visible_if: { field: 'satisfaction', equals: 'Dissatisfied' } },
  { id: 'q4', field: 'recommend_score', label: 'How likely are you to recommend us?', kind: 'nps', required: true },
  { id: 'q5', field: 'contact_email', label: 'Email for a follow-up', kind: 'email', required: false },
]
type RouteDraft = { route?: string; form?: FormSummary; title?: string; questions?: Question[]; active?: boolean; acceptingResponses?: boolean }
const slug = (text: string) => text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'question'
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
const phoneCountries = getCountries().map((code) => ({ code, name: regionNames.of(code) || code, callingCode: getCountryCallingCode(code) })).sort((a, b) => a.name.localeCompare(b.name))
const countryFlag = (code: string) => String.fromCodePoint(...[...code.toUpperCase()].map((character) => 127397 + character.charCodeAt(0)))
const urlContextKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'source', 'locale', 'product', 'event', 'event_id'] as const
const urlContextLabels: Record<string, string> = { utm_source: 'Campaign source', utm_medium: 'Campaign medium', utm_campaign: 'Campaign', utm_content: 'Campaign content', source: 'Source code', locale: 'Locale', product: 'Product code', event: 'Event code', event_id: 'External event ID' }
function readURLContext(): Record<string, string> {
  const params = new URLSearchParams(location.search)
  const result: Record<string, string> = {}
  for (const key of urlContextKeys) {
    const value = params.get(key)?.trim()
    if (value && value.length <= 128 && !/[\u0000-\u001f\u007f]/.test(value)) result[key] = value
  }
  return result
}
function readURLPrefill(questions: Question[]): Record<string, unknown> {
  const params = new URLSearchParams(location.search)
  const result: Record<string, unknown> = {}
  for (const question of questions) {
    if (!question.url_prefill || !['short_text', 'single_choice'].includes(question.kind)) continue
    const value = params.get(`prefill_${question.field}`)?.trim()
    if (!value || value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) continue
    if (question.kind === 'single_choice' && !question.options?.includes(value)) continue
    result[question.field] = value
  }
  return result
}
const questionVisible = (question: Question, answers: Record<string, unknown>) => !question.visible_if || answers[question.visible_if.field] === question.visible_if.equals
const conditionValues = (question: Question): Array<string | number> => question.kind === 'single_choice' ? question.options || [] : question.kind === 'rating' ? [1, 2, 3, 4, 5] : question.kind === 'nps' ? Array.from({ length: 11 }, (_, index) => index) : []
function normalizeQuestionConditions(items: Question[]): Question[] {
  const sources = new Map<string, Set<string | number>>()
  return items.map((question) => {
    const sourceOptions = question.visible_if ? sources.get(question.visible_if.field) : undefined
    const normalized = question.visible_if && !sourceOptions?.has(question.visible_if.equals) ? { ...question, visible_if: undefined } : question
    if (['single_choice', 'rating', 'nps'].includes(question.kind)) sources.set(question.field, new Set(conditionValues(question)))
    return normalized
  })
}

function PhoneQuestionInput({ question, value, onChange }: { question: Question; value: unknown; onChange: (value: unknown) => void }) {
  const answer = value && typeof value === 'object' ? value as { country_code?: string; e164?: string } : {}
  const localeCountry = navigator.language.split('-')[1]?.toUpperCase()
  const defaultCountry = phoneCountries.some((item) => item.code === localeCountry) ? localeCountry! : 'KE'
  const [country, setCountry] = useState(answer.country_code || defaultCountry)
  const [national, setNational] = useState(() => answer.e164 ? parsePhoneNumberFromString(answer.e164)?.formatNational() || '' : '')
  const update = (nextCountry: string, nextNational: string) => {
    const parsed = nextNational ? parsePhoneNumberFromString(nextNational, nextCountry as never) : undefined
    const e164 = parsed?.isValid() ? parsed.number : ''
    setNational(nextNational)
    onChange(nextNational.trim() ? { country_code: nextCountry, e164 } : undefined)
  }
  return <div className="phone-field">
    <label className="phone-country-label">Country
      <select aria-label={`${question.label} country`} value={country} onChange={(event) => { setCountry(event.target.value); update(event.target.value, national) }}>
        {phoneCountries.map((item) => <option value={item.code} key={item.code}>{countryFlag(item.code)} {item.name} (+{item.callingCode})</option>)}
      </select>
    </label>
    <input aria-label={question.label} type="tel" inputMode="tel" autoComplete="tel-national" required={question.required} maxLength={40} value={national} onChange={(event) => update(country, event.target.value)} placeholder={`+${getCountryCallingCode(country as never)} …`} />
  </div>
}

function QuestionInput({ question, value, onChange }: { question: Question; value: unknown; onChange: (value: unknown) => void }) {
  if (question.kind === 'phone') return <PhoneQuestionInput question={question} value={value} onChange={onChange} />
  if (question.kind === 'long_text') return <textarea aria-label={question.label} required={question.required} maxLength={5000} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} placeholder="Write your answer…" />
  if (question.kind === 'rating' || question.kind === 'nps') return <div className="rating-options" role="radiogroup" aria-label={question.label}>{Array.from({ length: question.kind === 'nps' ? 11 : 5 }, (_, index) => <button type="button" key={index} aria-pressed={value === index + (question.kind === 'rating' ? 1 : 0)} className={value === index + (question.kind === 'rating' ? 1 : 0) ? 'chosen' : ''} onClick={() => onChange(index + (question.kind === 'rating' ? 1 : 0))}>{index + (question.kind === 'rating' ? 1 : 0)}</button>)}</div>
  if (question.kind === 'single_choice' || question.kind === 'multi_choice') return <div className="choices">{(question.options || []).map((option) => {
    const selected = Array.isArray(value) ? value : []
    const atLimit = question.kind === 'multi_choice' && selected.length >= 20 && !selected.includes(option)
    return <label className="choice" key={option}><input type={question.kind === 'single_choice' ? 'radio' : 'checkbox'} name={question.id} checked={question.kind === 'single_choice' ? value === option : selected.includes(option)} disabled={atLimit} onChange={(event) => onChange(question.kind === 'single_choice' ? option : event.target.checked ? [...selected, option] : selected.filter((item) => item !== option))} />{option}</label>
  })}</div>
  return <input id={`question-${question.id}`} name={question.field} aria-label={question.label} type={question.kind === 'email' ? 'email' : 'text'} autoComplete={question.kind === 'email' ? 'email' : undefined} autoCapitalize={question.kind === 'email' ? 'none' : undefined} required={question.required} maxLength={question.kind === 'email' ? 254 : 500} value={String(value ?? '')} onChange={(event) => onChange(event.target.value)} onBlur={(event) => { if (question.kind === 'email') onChange(event.target.value.trim()) }} placeholder={question.kind === 'email' ? 'you@example.com' : 'Type your answer…'} />
}

function PublicForm({ route, questions, title, description, onSubmit }: { route: string; questions: Question[]; title: string; description: string; onSubmit?: (answers: Record<string, unknown>) => Promise<void> }) {
  const [answers, setAnswers] = useState<Record<string, unknown>>(() => route ? readURLPrefill(questions) : {})
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [honeypot, setHoneypot] = useState('')
  const started = useRef(false)
  const eventId = useMemo(() => { if (!route) return ''; const key = `undakit-forms-session:${route}`; let id = sessionStorage.getItem(key); if (!id) { id = crypto.randomUUID(); sessionStorage.setItem(key, id) } return id }, [route])
  useEffect(() => { if (route && !onSubmit) void engine.track(route, 'opened', eventId).catch(() => undefined) }, [route, onSubmit, eventId])
  const begin = () => { if (!started.current && route && !onSubmit) { started.current = true; void engine.track(route, 'started', eventId).catch(() => undefined) } }
  const visibleQuestions = questions.filter((question) => questionVisible(question, answers))
  const setAnswer = (field: string, value: unknown) => {
    begin()
    setAnswers((old) => {
      const next = { ...old, [field]: value }
      for (const question of questions) if (!questionVisible(question, next)) delete next[question.field]
      return next
    })
  }
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setError('')
    const missing = visibleQuestions.find((question) => {
      const answer = answers[question.field]
      return question.required && (answer === undefined || answer === null || answer === '' || (Array.isArray(answer) && answer.length === 0))
    })
    if (missing) { setError(`${missing.label} is required.`); return }
    const invalidEmail = visibleQuestions.find((question) => question.kind === 'email' && answers[question.field] && !(document.getElementById(`question-${question.id}`) as HTMLInputElement | null)?.checkValidity())
    if (invalidEmail) { setError(`Enter a valid email address for ${invalidEmail.label}.`); return }
    const invalidPhone = visibleQuestions.find((question) => question.kind === 'phone' && answers[question.field] && !(answers[question.field] as { e164?: string }).e164)
    if (invalidPhone) { setError(`Enter a valid phone number for ${invalidPhone.label}.`); return }
    setBusy(true)
    try { if (onSubmit) await onSubmit(answers); else await engine.submit(route, answers, eventId, honeypot, readURLContext()); setDone(true) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'We could not send your response. Please try again.') }
    finally { setBusy(false) }
  }
  if (done) return <section className="thanks"><span className="checkmark"><Check size={22} /></span><p className="eyebrow">RESPONSE RECEIVED</p><h1>Thank you for sharing.</h1><p>Your response has been sent. We appreciate you taking the time.</p></section>
  return <form className="respondent-card" noValidate onSubmit={submit} onInput={(event) => { if ((event.target as HTMLElement).getAttribute('name') !== 'company_website') begin() }}><p className="eyebrow">{route ? title.toLowerCase().includes('rsvp') ? 'PLEASE REPLY' : 'YOUR FEEDBACK MATTERS' : 'PREVIEW'}</p><h1>{title}</h1><p className="description">{description || 'A few quick questions. Your answers help us make things better.'}</p>
    {visibleQuestions.map((question, index) => <fieldset className="respondent-question" key={question.id}><legend><span className="q-index">{String(index + 1).padStart(2, '0')}</span>{question.label}{question.required && <span className="required">Required</span>}</legend><QuestionInput question={question} value={answers[question.field]} onChange={(value) => setAnswer(question.field, value)} /></fieldset>)}
    <label className="honeypot" aria-hidden="true">Leave this field empty<input tabIndex={-1} autoComplete="off" name="company_website" value={honeypot} onChange={(event) => setHoneypot(event.target.value)} /></label>
    {error && <p className="error" role="alert">{error}</p>}<button className="primary submit" disabled={busy}>{busy ? 'Sending…' : <>Send response <Send size={16} /></>}</button><p className="privacy-note">Your response is only shared with this organization.</p>
  </form>
}

export default function App() {
  const publicRoute = new URLSearchParams(location.search).get('route') || (location.pathname.startsWith('/f/') ? `/${location.pathname.slice(3)}` : '')
  const initialRouteParams = new URLSearchParams(location.search)
  const accountRoute = initialRouteParams.get('account')
  const formTabRoute = initialRouteParams.get('tab')
  const routeDraft = (() => {
    const route = initialRouteParams.get('form')
    if (!route) return null
    try {
      const value = JSON.parse(sessionStorage.getItem('hoja-form-route-draft') || 'null') as RouteDraft | null
      return value?.route === route && value.form ? value : null
    } catch { return null }
  })()
  const writeRoute = (values: { workspace?: 'home'|'forms'|'storefront'; section?: string; account?: 'profile'|'billing'|null; form?: string|null; tab?: 'build'|'preview'|'share'|'responses' }) => {
    const params = new URLSearchParams(location.search)
    for (const key of ['workspace', 'section', 'account', 'form', 'tab']) params.delete(key)
    if (values.workspace && values.workspace !== 'forms') params.set('workspace', values.workspace)
    if (values.section) params.set('section', values.section)
    if (values.account) params.set('account', values.account)
    if (values.form) params.set('form', values.form)
    if (values.tab) params.set('tab', values.tab)
    history.pushState(null, '', `${location.pathname}${params.size ? `?${params}` : ''}${location.hash}`)
  }
  const [forms, setForms] = useState<FormSummary[]>([])
  const [formsLoading, setFormsLoading] = useState(false)
  const [homeOpen, setHomeOpenState] = useState(initialRouteParams.get('workspace') === 'home' || (!initialRouteParams.has('workspace') && !initialRouteParams.has('form') && !accountRoute))
  const [storefrontOpen, setStorefrontOpenState] = useState(initialRouteParams.get('workspace') === 'storefront')
  const [homeStorefrontStatus, setHomeStorefrontStatus] = useState<'loading'|'published'|'not_published'|'unavailable'>('loading')
  const [recentFormNames, setRecentFormNames] = useState<string[]>([])
  const [accountPage, setAccountPageState] = useState<'profile'|'billing'|null>(accountRoute === 'profile' || accountRoute === 'billing' ? accountRoute : null)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [workspaceUser, setWorkspaceUser] = useState<WorkspaceUser | null>(null)
  const [selected, setSelectedState] = useState<FormSummary | null>(routeDraft?.form || null)
  const [tab, setTabState] = useState<'build'|'preview'|'share'|'responses'>(formTabRoute === 'preview' || formTabRoute === 'share' || formTabRoute === 'responses' ? formTabRoute : 'build')
  const [title, setTitle] = useState(routeDraft?.title || routeDraft?.form?.label || 'Customer feedback')
  const [questions, setQuestions] = useState<Question[]>(routeDraft?.questions || routeDraft?.form?.questions || feedbackQuestions)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [responses, setResponses] = useState<FormResponse[]>([])
  const [responseTotal, setResponseTotal] = useState(0)
  const [selectedResponse, setSelectedResponse] = useState<FormResponse | null>(null)
  const [funnel, setFunnel] = useState<{opened:number;started:number;submitted:number} | null>(null)
  const [copied, setCopied] = useState(false)
  const [externalEventId, setExternalEventId] = useState('')
  const [sharePathPrefix, setSharePathPrefix] = useState('')
  const [active, setActive] = useState(Boolean(routeDraft?.active ?? routeDraft?.form?.active))
  const [acceptingResponses, setAcceptingResponses] = useState(routeDraft?.acceptingResponses ?? routeDraft?.form?.acceptingResponses ?? true)
  const [publicInfo, setPublicInfo] = useState<{ title: string; questions: Question[]; acceptingResponses: boolean; publicPathPrefix: string } | null>(null)
  const [draggedQuestion, setDraggedQuestion] = useState<string | null>(null)
  const [orderAnnouncement, setOrderAnnouncement] = useState('')
  const [authState, setAuthState] = useState<'checking'|'signed_in'|'signed_out'|'unavailable'>(publicRoute ? 'signed_in' : 'checking')
  const recentFormStorageKey = workspaceUser?.name ? `hoja.recent-forms.v1:${workspaceUser.name}` : ''
  const recentForms = recentFormNames.map((name) => forms.find((form) => form.name === name)).filter((form): form is FormSummary => Boolean(form)).slice(0, 3)
  const route = selected?.route || `/forms/${slug(title).replaceAll('_','-')}`
  const formTitle = selected?.label || title
  const wordCount = questions.length

  const setSelected = (next: FormSummary | null) => {
    setHomeOpenState(false)
    setSelectedState(next)
    if (!next) { try { sessionStorage.removeItem('hoja-form-route-draft') } catch { /* Route remains usable without draft storage. */ } }
    writeRoute({ workspace: 'forms', form: next?.route || null, tab: next ? 'build' : undefined })
  }
  useEffect(() => {
    if (!selected) return
    try { sessionStorage.setItem('hoja-form-route-draft', JSON.stringify({ route: selected.route, form: selected, title, questions, active, acceptingResponses })) } catch { /* The current page remains usable if storage is unavailable. */ }
  }, [selected, title, questions, active, acceptingResponses])
  const setTab = (next: 'build'|'preview'|'share'|'responses') => {
    setTabState(next)
    if (selected) writeRoute({ workspace: 'forms', form: selected.route, tab: next })
  }
  const setStorefrontOpen = (next: boolean) => {
    setHomeOpenState(false)
    setStorefrontOpenState(next)
    setAccountPageState(null)
    setSelectedState(null)
    writeRoute({ workspace: next ? 'storefront' : 'forms', section: next ? new URLSearchParams(location.search).get('section') || 'business' : undefined })
  }
  const openStorefrontSection = (section: string) => {
    setHomeOpenState(false)
    setStorefrontOpenState(true)
    setAccountPageState(null)
    setSelectedState(null)
    writeRoute({ workspace: 'storefront', section })
  }
  const setHomeOpen = (next: boolean) => {
    setHomeOpenState(next)
    if (!next) return
    setStorefrontOpenState(false)
    setAccountPageState(null)
    setSelectedState(null)
    writeRoute({ workspace: 'home' })
  }
  const setAccountPage = (next: 'profile'|'billing'|null) => {
    setHomeOpenState(false)
    setAccountPageState(next)
    if (next) { setStorefrontOpenState(false); setSelectedState(null) }
    writeRoute({ workspace: 'forms', account: next })
  }
  useEffect(() => {
    const restore = () => {
      const params = new URLSearchParams(location.search)
      const account = params.get('account')
      const formRoute = params.get('form')
      setHomeOpenState(params.get('workspace') === 'home' || (!params.has('workspace') && !formRoute && !account))
      setStorefrontOpenState(params.get('workspace') === 'storefront')
      setAccountPageState(account === 'profile' || account === 'billing' ? account : null)
      const nextTab = params.get('tab')
      setTabState(nextTab === 'preview' || nextTab === 'share' || nextTab === 'responses' ? nextTab : 'build')
      let draft: RouteDraft | null = null
      try { draft = JSON.parse(sessionStorage.getItem('hoja-form-route-draft') || 'null') as RouteDraft | null } catch { draft = null }
      const match = formRoute ? forms.find((form) => form.route === formRoute) || (draft?.route === formRoute ? draft.form : undefined) : undefined
      setSelectedState(match || null)
      if (match) {
        setTitle(draft?.route === formRoute ? draft.title || match.label : match.label)
        setQuestions(draft?.route === formRoute ? draft.questions || match.questions : match.questions)
        setActive(draft?.route === formRoute ? Boolean(draft.active) : Boolean(match.active))
        setAcceptingResponses(draft?.route === formRoute ? draft.acceptingResponses !== false : match.acceptingResponses !== false)
      }
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [forms])

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const formRoute = params.get('form')
    if (!formRoute) return
    const match = forms.find((form) => form.route === formRoute)
    if (match && selected?.route !== match.route) {
      setSelectedState(match); setTitle(match.label); setQuestions(match.questions); setActive(Boolean(match.active)); setAcceptingResponses(match.acceptingResponses !== false)
    }
  }, [forms, selected?.route])

  useEffect(() => { if (!publicRoute) return; engine.publicView(publicRoute).then(({ view, public_path_prefix }) => { const comp = view.components?.find((item) => item.type === 'public_form'); const qs = JSON.parse(comp?.bindings.questions || '[]') as Question[]; setPublicInfo({ title: view.label, questions: qs, acceptingResponses: view.public_access?.allow_mutations !== false, publicPathPrefix: public_path_prefix || '' }); }).catch((cause) => setMessage(cause instanceof Error ? cause.message : 'This form could not be opened.')) }, [publicRoute])
  useEffect(() => {
    if (publicRoute) return
    let alive = true
    engine.currentUser().then((user) => { if (alive) { setWorkspaceUser(user); setAuthState('signed_in') } }).catch((cause) => {
      if (!alive) return
      if (cause instanceof EngineError && (cause.status === 401 || cause.status === 403)) setAuthState('signed_out')
      else { setAuthState('unavailable'); setMessage(cause instanceof Error ? cause.message : 'Could not verify your workspace session.') }
    })
    return () => { alive = false }
  }, [publicRoute])
  useEffect(() => {
    if (publicRoute || authState !== 'signed_in') return
    let alive = true
    setFormsLoading(true)
    engine.listForms().then((nextForms) => { if (alive) setForms(nextForms) }).catch((cause) => { if (alive) setMessage(cause instanceof Error ? cause.message : 'Connect to an Engine tenant to load and manage saved forms.') }).finally(() => { if (alive) setFormsLoading(false) })
    return () => { alive = false }
  }, [publicRoute, authState])
  useEffect(() => {
    if (authState !== 'signed_in') return
    let current = true
    setHomeStorefrontStatus('loading')
    engine.publicRecords('Storefront Settings', 1).then((records) => {
      if (current) setHomeStorefrontStatus(records.length ? 'published' : 'not_published')
    }).catch(() => { if (current) setHomeStorefrontStatus('unavailable') })
    return () => { current = false }
  }, [authState])
  useEffect(() => {
    if (!recentFormStorageKey) return
    try {
      const stored = JSON.parse(localStorage.getItem(recentFormStorageKey) || '[]') as unknown
      setRecentFormNames(Array.isArray(stored) ? stored.filter((name): name is string => typeof name === 'string').slice(0, 8) : [])
    } catch { setRecentFormNames([]) }
  }, [recentFormStorageKey])
  useEffect(() => {
    if (!selected || !recentFormStorageKey) return
    setRecentFormNames((current) => {
      const next = [selected.name, ...current.filter((name) => name !== selected.name)].slice(0, 8)
      try { localStorage.setItem(recentFormStorageKey, JSON.stringify(next)) } catch { /* Recent links are optional. */ }
      return next
    })
  }, [selected?.name, recentFormStorageKey])
  const signOut = async () => {
    setAccountMenuOpen(false)
    try { await fetch('/api/cloud/auth/signout', { method: 'POST', credentials: 'include' }) } catch { /* Revoke the Engine session even if Cloud is unreachable. */ }
    try { await engine.logout() } finally { location.assign('/login') }
  }
  useEffect(() => { if (!selected || tab !== 'responses') return; engine.responses(selected.route).then((page) => { setResponses(page.data); setResponseTotal(page.meta.total) }).catch((cause) => setMessage(cause instanceof Error ? cause.message : 'Could not load form responses.')); const to = new Date().toISOString().slice(0,10); const from = new Date(Date.now()-29*86400000).toISOString().slice(0,10); engine.analytics(selected.route,from,to).then(setFunnel).catch(() => setFunnel(null)) }, [selected, tab])
  useEffect(() => {
    if (!selected || !active) { setSharePathPrefix(sitePrefix()); return }
    const pathPrefix = sitePrefix()
    if (pathPrefix) { setSharePathPrefix(pathPrefix); return }
    let current = true
    setSharePathPrefix('')
    engine.publicView(selected.route).then(({ public_path_prefix }) => { if (current) setSharePathPrefix(public_path_prefix || '') }).catch(() => { if (current) setSharePathPrefix('') })
    return () => { current = false }
  }, [selected?.name, selected?.route, active])

  const updateQuestion = (id: string, change: Partial<Question>) => setQuestions((old) => normalizeQuestionConditions(old.map((question) => question.id === id ? { ...question, ...change } : question)))
  const moveQuestion = (id: string, delta: -1 | 1) => setQuestions((old) => {
    const from = old.findIndex((question) => question.id === id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= old.length) return old
    const next = [...old]
    const [item] = next.splice(from, 1)
    next.splice(to, 0, item)
    setOrderAnnouncement(`${item.label} moved to position ${to + 1} of ${old.length}.`)
    return normalizeQuestionConditions(next)
  })
  const dropQuestion = (targetId: string) => {
    if (!draggedQuestion || draggedQuestion === targetId) return
    setQuestions((old) => {
      const from = old.findIndex((question) => question.id === draggedQuestion)
      const to = old.findIndex((question) => question.id === targetId)
      if (from < 0 || to < 0) return old
      const next = [...old]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      setOrderAnnouncement(`${item.label} moved to position ${to + 1} of ${old.length}.`)
      return normalizeQuestionConditions(next)
    })
    setDraggedQuestion(null)
  }
  const createFrom = (kind: 'feedback'|'onboarding'|'developer'|'rsvp'|'survey'|'blank') => {
    const nextTitle = kind === 'onboarding' ? 'Customer onboarding' : kind === 'developer' ? 'Developer feedback' : kind === 'rsvp' ? 'Event RSVP' : kind === 'survey' ? 'Product survey' : kind === 'blank' ? 'Untitled form' : 'Customer feedback'
    const nextQuestions = kind === 'onboarding' ? onboardingQuestions : kind === 'developer' ? developerFeedbackQuestions : kind === 'rsvp' ? rsvpQuestions : kind === 'survey' ? surveyQuestions : kind === 'blank' ? [{ id: 'q1', field: 'answer', label: 'Your question', kind: 'short_text' as const, required: true }] : feedbackQuestions
    setSelected({ name: `form_${slug(nextTitle)}`, label: nextTitle, route: `/forms/${slug(nextTitle).replaceAll('_','-')}`, source_doctype: '', questions: nextQuestions })
    setTitle(nextTitle); setQuestions(nextQuestions); setActive(false); setAcceptingResponses(true)
    setTab('build'); setMessage('')
  }
  const save = async () => {
    setLoading(true); setMessage('')
    try {
      const name = selected?.name || `form_${slug(title)}`
      const doctype = RESPONSE_DOCTYPE
      if (selected?.source_doctype !== RESPONSE_DOCTYPE) await engine.ensureResponseType()
      const saved = await engine.saveForm({ name, label: title, route, source_doctype: doctype, questions }, undefined, acceptingResponses)
      const nextForm = { name, label: title, route, source_doctype: doctype, questions, draftVersion: saved.version_id, active, acceptingResponses }
      setSelected(nextForm)
      setForms((current) => [...current.filter((item) => item.name !== name), nextForm])
      setMessage('Draft saved in Engine. Activate this config version to make it publicly available.')
      return saved.version_id
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not save this form.') }
    finally { setLoading(false) }
  }
  const publish = async () => {
    setLoading(true); try { const version = selected?.draftVersion || await save(); if (!version) return; await engine.activate(version); setActive(true); if (selected) { setSelected({ ...selected, active: true, acceptingResponses, draftVersion: version }); setForms((current) => current.map((form) => form.name === selected.name ? { ...form, active: true, acceptingResponses, draftVersion: version } : form)) } setMessage('Published and ready to share.') } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not activate this form.') } finally { setLoading(false) }
  }
  const toggleResponses = async () => {
    if (!selected || !active) return
    const next = !acceptingResponses
    setLoading(true)
    try {
      await engine.setResponsesOpen(selected.name, next)
      setAcceptingResponses(next)
      setSelected({ ...selected, acceptingResponses: next, draftVersion: undefined })
      setForms((current) => current.map((form) => form.name === selected.name ? { ...form, acceptingResponses: next, draftVersion: undefined } : form))
      setMessage(next ? 'This form is accepting responses again.' : 'This form is closed to new responses.')
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not change response collection.') }
    finally { setLoading(false) }
  }
  const shareUrl = (channel?: 'email' | 'whatsapp' | 'sms') => {
    const pathPrefix = sitePrefix() || sharePathPrefix
    if (!pathPrefix) return ''
    const url = new URL(`${location.origin}${pathPrefix}/`)
    url.searchParams.set('route', route)
    if (channel) {
      url.searchParams.set('utm_source', 'hoja')
      url.searchParams.set('utm_medium', channel)
      url.searchParams.set('utm_campaign', slug(formTitle))
    }
    const eventId = externalEventId.trim()
    if (eventId) url.searchParams.set('event_id', eventId)
    return url.toString()
  }
  const copyLink = async () => { const link = shareUrl(); if (!link) return; await navigator.clipboard.writeText(link); setCopied(true); window.setTimeout(() => setCopied(false), 1800) }
  const channelShareLink = (channel: 'email' | 'whatsapp' | 'sms') => {
    return shareUrl(channel)
  }
  const channelShareTarget = (channel: 'email' | 'whatsapp' | 'sms') => {
    const link = channelShareLink(channel)
    const body = `Hi, please share your feedback using this form: ${link}`
    if (channel === 'email') return `mailto:?subject=${encodeURIComponent(`Feedback request: ${formTitle}`)}&body=${encodeURIComponent(body)}`
    if (channel === 'whatsapp') return `https://wa.me/?text=${encodeURIComponent(body)}`
    return `sms:?body=${encodeURIComponent(body)}`
  }
  const exportCSV = async () => { try { const csv = await engine.exportResponses(route); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); link.download = `${slug(formTitle)}-responses.csv`; link.click(); URL.revokeObjectURL(link.href) } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not export responses.') } }
  const decodedResponses = responses.map((row) => ({ ...row, ...row.answers })) as Array<FormResponse & Record<string, unknown>>
  const openResponse = async (row: FormResponse) => { if (!selected) return; setSelectedResponse(row); try { setSelectedResponse(await engine.responseDetail(selected.route, row.id)) } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'Could not load response details.') } }
  const scoreInsights = questions.filter((question) => question.kind === 'rating' || question.kind === 'nps').flatMap((question) => {
    const scores = decodedResponses.map((row) => row[question.field]).filter((value): value is number => typeof value === 'number')
    if (!scores.length) return []
    if (question.kind === 'nps') {
      const score = Math.round((scores.filter((value) => value >= 9).length / scores.length - scores.filter((value) => value <= 6).length / scores.length) * 100)
      return [{ label: 'NPS', value: `${score > 0 ? '+' : ''}${score}`, detail: `${scores.length} responses` }]
    }
    const average = scores.reduce((sum, value) => sum + value, 0) / scores.length
    return [{ label: 'Average rating', value: `${average.toFixed(1)} / 5`, detail: `${scores.length} responses` }]
  })
  const count = responseTotal
  const publicQuestions = useMemo(() => publicInfo?.questions || [], [publicInfo])

  if (publicRoute) {
    const localHost = ['localhost', '127.0.0.1', '::1'].includes(location.hostname)
    const wrongWorkspaceLink = Boolean(localHost && publicInfo?.publicPathPrefix && sitePrefix() !== publicInfo.publicPathPrefix)
    return <main className="public-page"><header className="respondent-brand"><span className="logo">h</span> Hoja</header>{publicInfo ? wrongWorkspaceLink ? <section className="closed-form"><span className="closed-mark"><Check size={20}/></span><p className="eyebrow">LINK NEEDS UPDATING</p><h1>This form link is missing its workspace</h1><p>Ask the form owner to copy a fresh link from Hoja. This link may open a different workspace.</p></section> : publicInfo.acceptingResponses ? <PublicForm route={publicRoute} title={publicInfo.title} description="" questions={publicQuestions} /> : <section className="closed-form"><span className="closed-mark"><Check size={20}/></span><p className="eyebrow">RESPONSES CLOSED</p><h1>This form is closed</h1><p>This form is no longer accepting responses. Thank you for your interest.</p></section> : <div className="loading">{message || 'Opening form…'}</div>}<footer>Powered by <b>Undakit</b></footer></main>
  }

  if (authState === 'checking') return <main className="auth-page"><section className="auth-card auth-loading-card" role="status" aria-label="Loading workspace"><span className="logo">u</span><span className="skeleton-line skeleton-title"/><span className="skeleton-line skeleton-copy"/><span className="skeleton-line skeleton-copy short"/><span className="skeleton-block"/></section></main>
  if (authState === 'signed_out') {
    const returnTo = `${location.pathname}${location.search}`
    const loginUrl = `${sitePrefix()}/workspace/auth/login?returnTo=${encodeURIComponent(returnTo)}`
    return <main className="auth-page"><section className="auth-card"><span className="logo">h</span><p className="eyebrow">HOJA BY UNDAKIT</p><h1>Sign in to manage forms</h1><p>Form creation, publishing, and response review are available to signed-in workspace members.</p><a className="primary auth-login" href={loginUrl}>Sign in to your workspace <ArrowUpRight size={16}/></a><small>Public forms stay available to respondents without an account.</small></section></main>
  }
  if (authState === 'unavailable') return <main className="auth-page"><section className="auth-card"><span className="logo">h</span><p className="eyebrow">HOJA BY UNDAKIT</p><h1>Workspace unavailable</h1><p>{message || 'We could not verify your workspace session.'}</p><button className="primary auth-login" onClick={() => location.reload()}>Try again</button></section></main>

  return <div className="app-shell"><aside className="sidebar"><div className="brand"><span className="logo">h</span><span>Undakit <b>Hoja</b></span></div><div className="nav-label">WORKSPACE</div><button className={`nav${homeOpen ? ' active' : ''}`} onClick={() => setHomeOpen(true)}><House size={17}/> Home</button><button className={`nav${!homeOpen && !storefrontOpen ? ' active' : ''}`} onClick={() => { setAccountPage(null); setStorefrontOpen(false) }}><FilePlus2 size={17}/> Forms <span>{forms.length}</span></button><button className={`nav${storefrontOpen ? ' active' : ''}`} onClick={() => { setAccountPage(null); setStorefrontOpen(true) }}><Store size={17}/> Storefront</button><button className="sidebar-bottom sidebar-account" onClick={() => { setAccountPage('profile'); setStorefrontOpen(false) }}><span className="avatar">{(workspaceUser?.full_name || workspaceUser?.name || workspaceUser?.email || 'A').slice(0, 1).toUpperCase()}</span><span><b>{workspaceUser?.full_name || workspaceUser?.name || 'Your account'}</b><small>{workspaceUser?.email || 'Profile and billing'}</small></span><Settings2 size={17}/></button></aside>
    <nav className="mobile-app-nav" aria-label="Hoja apps"><button className={homeOpen ? 'active' : ''} aria-current={homeOpen ? 'page' : undefined} onClick={() => setHomeOpen(true)}><House size={18}/>Home</button><button className={!homeOpen && !storefrontOpen && !accountPage ? 'active' : ''} aria-current={!homeOpen && !storefrontOpen && !accountPage ? 'page' : undefined} onClick={() => { setAccountPage(null); setStorefrontOpen(false) }}><FilePlus2 size={18}/>Forms</button><button className={storefrontOpen ? 'active' : ''} aria-current={storefrontOpen ? 'page' : undefined} onClick={() => { setAccountPage(null); setStorefrontOpen(true) }}><Store size={18}/>Storefront</button></nav>
    <main className="main"><header className={`topbar${!homeOpen && !storefrontOpen && !accountPage ? ' has-create-action' : ''}`}><div><span>Workspace</span><ChevronRight size={14}/><b>{accountPage ? accountPage === 'billing' ? 'Billing' : 'Profile' : homeOpen ? 'Home' : storefrontOpen ? 'Storefront' : selected ? formTitle : 'Forms'}</b></div><div className={`top-actions${!homeOpen && !storefrontOpen && !accountPage ? ' has-create-action' : ''}`}><span className="connection"><i/> Engine connected</span>{!homeOpen && !storefrontOpen && !accountPage && <button className="primary" onClick={() => createFrom('blank')}><Plus size={16}/> New form</button>}<div className="account-menu-wrap"><button className="account-menu-trigger secondary" aria-label="Account menu" aria-expanded={accountMenuOpen} onClick={() => setAccountMenuOpen((open) => !open)}><UserRound size={15}/><span>{workspaceUser?.full_name || workspaceUser?.name || 'Account'}</span></button>{accountMenuOpen && <div className="account-menu" role="menu"><button role="menuitem" onClick={() => { setAccountPage('profile'); setAccountMenuOpen(false); setStorefrontOpen(false) }}><UserRound size={15}/> Profile</button><button role="menuitem" onClick={() => { setAccountPage('billing'); setAccountMenuOpen(false); setStorefrontOpen(false) }}><CreditCard size={15}/> Billing</button><button role="menuitem" onClick={() => void signOut()}><LogOut size={15}/> Sign out</button></div>}</div></div></header>
      {accountPage ? <AccountWorkspace page={accountPage} onPage={setAccountPage} onBack={() => setAccountPage(null)}/> : homeOpen ? <section className="apps-home" aria-labelledby="apps-home-title"><div className="apps-home-intro"><p className="eyebrow">HOJA WORKSPACE</p><h1 id="apps-home-title">What would you like to work on?</h1><p>Choose an app. Switch whenever you need.</p></div><section className="apps-home-section" aria-labelledby="apps-home-section-title"><div className="apps-home-section-heading"><h2 id="apps-home-section-title">Your apps</h2><span>2 apps</span></div><div className="apps-home-grid"><button className="apps-home-card" onClick={() => { setAccountPageState(null); setStorefrontOpen(false) }}><span className="apps-home-icon"><FilePlus2 size={21}/></span><span className="apps-home-label">FORMS</span><h3>Ask questions. Learn from answers.</h3><p>Build forms and review answers.</p><span className="apps-home-open">Open Forms <ArrowUpRight size={16}/></span></button><button className="apps-home-card" onClick={() => setStorefrontOpen(true)}><span className="apps-home-icon"><Store size={21}/></span><span className="apps-home-label">STOREFRONT</span><h3>Show what you sell. Manage orders.</h3><p>Publish products and manage orders.</p><span className={`apps-home-status ${homeStorefrontStatus}`}>{homeStorefrontStatus === 'loading' ? 'Checking status' : homeStorefrontStatus === 'published' ? 'Published' : homeStorefrontStatus === 'not_published' ? 'Not published' : 'Status unavailable'}</span><span className="apps-home-open">Open Storefront <ArrowUpRight size={16}/></span></button></div></section><section className="apps-home-quick" aria-label="Quick actions"><span>Quick actions</span><button onClick={() => createFrom('blank')}><Plus size={15}/>New form</button><button onClick={() => openStorefrontSection(homeStorefrontStatus === 'published' ? 'products' : 'business')}><Plus size={15}/>{homeStorefrontStatus === 'published' ? 'Add product' : homeStorefrontStatus === 'not_published' ? 'Set up Storefront' : 'Open Storefront'}</button></section>{recentForms.length > 0 && <section className="apps-home-recent" aria-labelledby="apps-home-recent-title"><div className="apps-home-section-heading"><h2 id="apps-home-recent-title">Recent forms</h2><button onClick={() => { setAccountPageState(null); setStorefrontOpen(false) }}>All forms <ArrowUpRight size={14}/></button></div><div className="apps-home-recent-list">{recentForms.map((form) => <button key={form.name} onClick={() => { setSelected(form); setTitle(form.label); setQuestions(form.questions); setActive(Boolean(form.active)); setAcceptingResponses(form.acceptingResponses !== false); setTab('build') }}><span className="saved-icon"><FilePlus2 size={16}/></span><b>{form.label}</b><small>{form.questions.length} questions</small><span className={`apps-home-form-state ${form.active ? 'published' : ''}`}>{form.active ? 'Published' : 'Draft'}</span><ChevronRight size={15}/></button>)}</div></section>}</section> : storefrontOpen ? <StorefrontWorkspace/> : <>
      {selected ? <><section className="editor-heading"><button className="back" onClick={() => setSelected(null)}><ArrowLeft size={16}/> All forms</button><div className="heading-row"><div><input className="title-input" value={title === 'Customer feedback' && selected ? selected.label : title} onChange={(event) => setTitle(event.target.value)} aria-label="Form title"/><p>Make it easy for people to tell you what matters.</p></div><div className="heading-actions"><span className={`status ${active ? 'published' : ''}`}><i/>{active ? 'Published' : 'Draft'}</span>{active && !acceptingResponses && <span className="status paused"><i/>Not accepting inputs</span>}<button className="secondary" onClick={save} disabled={loading}>Save draft</button><button className="primary" onClick={publish} disabled={loading}>{active ? 'Update' : 'Publish'}</button></div></div><div className="tabs">{(['build','preview','share','responses'] as const).map((item) => <button key={item} className={tab === item ? 'selected' : ''} onClick={() => setTab(item)}>{item === 'build' ? 'Build' : item === 'preview' ? 'Preview' : item === 'share' ? 'Share' : `Responses${count ? ` · ${count}` : ''}`}</button>)}</div></section>
      {tab === 'build' && <div className="builder"><section className="question-list"><div className="section-title"><div><h2>Questions</h2><p>{wordCount} questions · about 1 min</p></div><button className="secondary" onClick={() => setQuestions([...questions, { id: `q${Date.now()}`, field: `question_${questions.length + 1}`, label: 'New question', kind: 'short_text', required: false }])}><Plus size={15}/> Add question</button></div><p className="sr-only" aria-live="polite">{orderAnnouncement}</p>{questions.map((question,index) => <article className={`question-edit${draggedQuestion === question.id ? ' dragging' : ''}`} key={question.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); dropQuestion(question.id) }}><div className="question-order"><button className="icon-button drag-handle" draggable aria-label={`Drag ${question.label} to reorder`} title="Drag to reorder" onDragStart={(event) => { setDraggedQuestion(question.id); event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', question.id) }} onDragEnd={() => setDraggedQuestion(null)}><GripVertical size={16}/></button><span className="q-index">{String(index+1).padStart(2,'0')}</span><button className="icon-button" aria-label={`Move ${question.label} up`} title="Move up" disabled={index === 0} onClick={() => moveQuestion(question.id, -1)}><ArrowUp size={15}/></button><button className="icon-button" aria-label={`Move ${question.label} down`} title="Move down" disabled={index === questions.length - 1} onClick={() => moveQuestion(question.id, 1)}><ArrowDown size={15}/></button></div><div className="q-edit-body"><input className="question-label" aria-label={`Question label ${index + 1}`} value={question.label} onChange={(event) => updateQuestion(question.id,{ label:event.target.value,field:slug(event.target.value) })}/><div className="q-controls"><select aria-label={`Question type for ${question.label}`} value={question.kind} onChange={(event) => updateQuestion(question.id,{kind:event.target.value as QuestionKind, url_prefill:['short_text','single_choice'].includes(event.target.value) ? question.url_prefill : false, options:['single_choice','multi_choice'].includes(event.target.value) ? question.options || ['Option 1','Option 2'] : undefined})}>{kinds.map((kind) => <option key={kind.kind} value={kind.kind}>{kind.label}</option>)}</select><label className="toggle"><input type="checkbox" checked={question.required} onChange={(event) => updateQuestion(question.id,{required:event.target.checked})}/> Required</label>{['short_text','single_choice'].includes(question.kind) && <label className="toggle"><input type="checkbox" aria-label={`Allow URL prefill for ${question.label}`} checked={Boolean(question.url_prefill)} onChange={(event) => updateQuestion(question.id,{url_prefill:event.target.checked})}/> URL prefill</label>}{question.url_prefill && <small className="logic-help">Use prefill_{question.field}=value in the link. Avoid personal information in URL values.</small>}<button className="icon-button remove-question" aria-label={`Remove ${question.label}`} title="Remove question" onClick={() => setQuestions(questions.filter((item) => item.id !== question.id))}><Trash2 size={16}/></button></div>{question.options && <input className="options-input" value={question.options.join(', ')} onChange={(event) => updateQuestion(question.id,{ options:event.target.value.split(',').map((option) => option.trim()) })} aria-label="Comma-separated choices"/>}<div className="logic-control"><label>Show when<select aria-label={`Show condition for ${question.label}`} value={question.visible_if ? JSON.stringify([question.visible_if.field, question.visible_if.equals]) : ''} onChange={(event) => { if (!event.target.value) { updateQuestion(question.id, { visible_if: undefined }); return } const [field, equals] = JSON.parse(event.target.value) as [string, string]; updateQuestion(question.id, { visible_if: { field, equals } }) }}><option value="">Always show</option>{questions.slice(0, index).filter((source) => ['single_choice', 'rating', 'nps'].includes(source.kind)).flatMap((source) => conditionValues(source).map((option) => <option key={`${source.field}:${option}`} value={JSON.stringify([source.field, option])}>{source.label}: {option}</option>))}</select></label>{questions.slice(0, index).filter((source) => ['single_choice', 'rating', 'nps'].includes(source.kind)).length === 0 && <small className="logic-help">Add an earlier choice, rating, or NPS question to create a condition.</small>}</div></div></article>)}<button className="add-line" onClick={() => setQuestions([...questions, { id:`q${Date.now()}`,field:`question_${questions.length+1}`,label:'New question',kind:'short_text',required:false }])}><Plus size={16}/> Add another question</button></section><aside className="builder-help"><div className="tip-mark"><Sparkles size={17}/></div><h3>Keep it human</h3><p>Short forms get more thoughtful answers. Ask only what helps you take the next step.</p><div className="tip-rule"/><p className="helper">Responses are stored in your Engine tenant. Public submission rules are enforced by Engine.</p></aside></div>}
      {tab === 'preview' && <div className="preview-wrap"><PublicForm route="" title={formTitle} description="We’d love to hear how things are going." questions={questions} onSubmit={async () => { setMessage('Preview only. Save and publish to collect real responses.') }}/></div>}
      {tab === 'share' && <div className="share-panel"><div className="share-icon"><ArrowUpRight/></div><h2>{active ? acceptingResponses ? 'Your form is live' : 'Your form is closed' : 'Ready to share?'}</h2><p>{active ? acceptingResponses ? 'Your form is available and accepting responses.' : 'The link still opens, but new responses are blocked.' : 'Publish to make your form available to anyone with the link.'}</p>{active && <div className={`response-control ${acceptingResponses ? 'is-open' : 'is-closed'}`}><span><i/>{acceptingResponses ? 'Accepting responses' : 'Responses paused'}</span><button className="secondary" onClick={() => void toggleResponses()} disabled={loading}>{loading ? 'Updating…' : acceptingResponses ? 'Stop responses' : 'Reopen form'}</button></div>}<label className="event-id-field">External event ID <input value={externalEventId} maxLength={128} onChange={(event) => setExternalEventId(event.target.value)} placeholder="e.g. ticket_8f31 or order_2049"/><small>Responses from this link will carry this ID. Use an opaque ID, not a name, phone number, email, or other personal data.</small></label><div className="link-box"><span>{shareUrl() || 'Resolving this workspace’s secure form link…'}</span><button className="secondary" onClick={copyLink} disabled={!shareUrl()}><Copy size={15}/>{copied ? 'Copied' : 'Copy link'}</button></div><button className="primary publish" onClick={publish} disabled={loading}>{loading ? 'Saving…' : active ? 'Update' : 'Publish form'} <ArrowUpRight size={16}/></button><div className="share-channels" aria-label="Share form using a message app">{([{ id: 'email', label: 'Email', icon: Mail }, { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle }, { id: 'sms', label: 'SMS', icon: Smartphone }] as const).map(({ id, label, icon: Icon }) => active && acceptingResponses && shareUrl() ? <a className="secondary share-channel" key={id} href={channelShareTarget(id)} target={id === 'whatsapp' ? '_blank' : undefined} rel={id === 'whatsapp' ? 'noreferrer' : undefined}><Icon size={16}/>{label}</a> : <button className="secondary share-channel" key={id} disabled title={active ? 'Reopen this form before sharing it.' : 'Publish this form before sharing it.'}><Icon size={16}/>{label}</button>)}</div><p className="share-note">Email, WhatsApp and SMS open a message with your form link. Choose recipients and send from your own account. Channel tags help compare responses in analytics.</p></div>}
      {tab === 'responses' && <div className="responses-page"><div className="metric-row"><div className="metric"><span>Opened</span><strong>{funnel?.opened ?? '—'}</strong><small>Unique form sessions · 30 days</small></div><div className="metric"><span>Started</span><strong>{funnel?.started ?? '—'}</strong><small>First answer entered</small></div><div className="metric"><span>Submitted</span><strong>{funnel?.submitted ?? count}</strong><small>Confirmed by Engine</small></div><div className="metric"><span>Completion</span><strong>{funnel?.opened ? `${Math.round((funnel.submitted/funnel.opened)*100)}%` : '—'}</strong><small>Submitted / opened</small></div></div>{scoreInsights.length > 0 && <div className="score-insights">{scoreInsights.map((item) => <div className="score-insight" key={item.label}><span>{item.label}</span><strong>{item.value}</strong><small>{item.detail}</small></div>)}</div>}<div className="response-head"><div><h2>Responses</h2><p>Answers are available only to users with Engine read access.</p></div><button className="secondary" onClick={() => void exportCSV()} disabled={!responseTotal}><Download size={16}/> Export CSV</button></div>{responses.length ? <div className="response-table">{decodedResponses.map((row) => <button className="response-row" key={row.id} onClick={() => void openResponse(row)}><span className="response-date">{String(row.created_at || 'Response')}</span>{questions.slice(0,2).map((question) => <span data-question={question.label} key={question.id}>{String(row[question.field] ?? '—')}</span>)}</button>)}</div> : <div className="empty-responses"><MessageSquareText size={24}/><h3>No responses yet</h3><p>Share your form and answers will appear here.</p></div>}{selectedResponse && <div className="response-overlay" onClick={() => setSelectedResponse(null)}><section role="dialog" aria-modal="true" aria-labelledby="response-detail-title" className="response-detail" onClick={(event) => event.stopPropagation()}><button className="secondary close-detail" onClick={() => setSelectedResponse(null)}>Close</button><p className="eyebrow">SUBMITTED RESPONSE</p><h2 id="response-detail-title">Response {selectedResponse.id}</h2><p className="response-detail-date">{String(selectedResponse.created_at || '')}</p>{selectedResponse.url_context && Object.entries(selectedResponse.url_context).length > 0 && <section className="url-context"><h3>Link context</h3>{Object.entries(selectedResponse.url_context).map(([key, value]) => <div key={key}><b>{urlContextLabels[key] || key}</b><span>{value}</span></div>)}</section>}{questions.map((question) => { const answer = selectedResponse.answers?.[question.field]; return <div className="answer-detail" key={question.id}><b>{question.label}</b><p>{Array.isArray(answer) ? answer.join(', ') : String(answer ?? '—')}</p></div> })}</section></div>}</div>}
      {message && <div className="notice" role="status">{message}{message.startsWith('Sign in') && <a href={`${sitePrefix()}/workspace/auth/login`}>Sign in</a>}<button onClick={() => setMessage('')}>Dismiss</button></div>}
      </> : <><div className="welcome"><div><p className="eyebrow">LISTEN, LEARN, IMPROVE</p><h1>Good questions lead to <em>better work.</em></h1><p>Collect feedback, welcome new customers, and learn what people need.</p></div><div className="welcome-art"><span className="art-card card-a">What should we improve?</span><span className="art-card card-b">★★★★★</span><span className="art-dot"/></div></div><section className="template-section"><div className="section-title"><div><h2>Start with a template</h2><p>A clear starting point, ready for your voice.</p></div><button className="text-button" onClick={() => createFrom('blank')}>Start from scratch <ChevronRight size={16}/></button></div><div className="template-grid"><button className="template-card feedback" onClick={() => createFrom('feedback')}><span className="template-mark"><MessageSquareText size={19}/></span><span className="template-category">CUSTOMER EXPERIENCE</span><b>Customer feedback</b><p>Learn what’s working and what could be better.</p><span className="template-start">Use template <ArrowUpRight size={15}/></span></button><button className="template-card onboarding" onClick={() => createFrom('onboarding')}><span className="template-mark"><Sparkles size={19}/></span><span className="template-category">GETTING STARTED</span><b>Customer onboarding</b><p>Welcome people and learn what they’re here to do.</p><span className="template-start">Use template <ArrowUpRight size={15}/></span></button><button className="template-card developer" onClick={() => createFrom('developer')}><span className="template-mark"><Lightbulb size={19}/></span><span className="template-category">DEVELOPER FEEDBACK</span><b>Bug reports and ideas</b><p>Collect reproducible issues, feature needs, and support questions.</p><span className="template-start">Use template <ArrowUpRight size={15}/></span></button><button className="template-card rsvp" onClick={() => createFrom('rsvp')}><span className="template-mark"><Check size={19}/></span><span className="template-category">EVENTS</span><b>Event RSVP</b><p>Collect attendance, guest count, and requests with one shareable link.</p><span className="template-start">Use template <ArrowUpRight size={15}/></span></button><button className="template-card survey" onClick={() => createFrom('survey')}><span className="template-mark"><ClipboardList size={19}/></span><span className="template-category">SURVEY</span><b>Product survey</b><p>Ask a few questions and follow up based on each person’s answer.</p><span className="template-start">Use template <ArrowUpRight size={15}/></span></button><button className="template-card blank" onClick={() => createFrom('blank')}><span className="template-mark"><Plus size={19}/></span><span className="template-category">YOUR OWN IDEA</span><b>Blank form</b><p>Start with one good question and build from there.</p><span className="template-start">Create a form <ArrowUpRight size={15}/></span></button></div></section><section className="forms-section"><div className="section-title"><div><h2>Your forms</h2><p>Drafts and published forms in this workspace.</p></div></div>{formsLoading ? <div className="forms-list-skeleton" role="status" aria-label="Loading forms">{[0,1,2].map((item) => <div className="form-row-skeleton" key={item}><span/><i/><b/><small/></div>)}</div> : forms.length ? forms.map((form) => <button className="saved-form" key={form.name} onClick={() => {setSelected(form);setTitle(form.label);setQuestions(form.questions);setActive(Boolean(form.active));setAcceptingResponses(form.acceptingResponses !== false);setTab('build')}}><span className="saved-icon"><FilePlus2 size={17}/></span><b>{form.label}</b><span>{form.questions.length} questions</span><span className="route-chip">{form.route}</span><ChevronRight size={16}/></button>) : <div className="empty-list">{message ? 'Connect a tenant and the forms you create will show here.' : 'Your new forms will appear here.'}</div>}</section></>}
      </>}</main></div>
}
