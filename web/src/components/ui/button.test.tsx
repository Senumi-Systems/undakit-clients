// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from '@/components/ui/toast'
import { Button as LegacyButton } from './button'
import { Button } from './primitives'

vi.mock('@/components/ui/toast', () => ({ toast: { show: vi.fn() } }))

afterEach(() => cleanup())

const classOf = (html: string) => (html.match(/<button[^>]*class="([^"]*)"/)?.[1] ?? '').split(/\s+/)
const markup = (node: React.ReactElement) => renderToStaticMarkup(node)

describe('Button variants (design book names)', () => {
  it.each([
    { name: 'primary is filled ink', variant: 'primary' as const, has: ['bg-ws-action', 'text-ws-paper', 'border-0', 'uk-btn-primary'], hasNot: ['bg-ws-red'] },
    { name: 'secondary is bordered paper', variant: 'secondary' as const, has: ['border-ws-line-2', 'bg-ws-paper', 'text-ws-ink', 'uk-btn-default'], hasNot: ['bg-ws-action'] },
    { name: 'quiet has no border or fill', variant: 'quiet' as const, has: ['bg-transparent', 'text-ws-ink', 'uk-btn-ghost'], hasNot: ['border-ws-line-2', 'bg-ws-paper'] },
    { name: 'danger quiet is white with red text and a line-2 border', variant: 'danger-quiet' as const, has: ['bg-ws-paper', 'border-ws-line-2', 'text-ws-red', 'uk-btn-destructive'], hasNot: ['bg-ws-red'] },
    { name: 'danger is filled red with paper text', variant: 'danger' as const, has: ['bg-ws-red', 'text-ws-paper', 'border-0'], hasNot: ['border-ws-line-2', 'text-ws-red'] },
  ])('$name', ({ variant, has, hasNot }) => {
    const classes = classOf(markup(<Button variant={variant}>Save</Button>))
    for (const token of has) expect(classes).toContain(token)
    for (const token of hasNot) expect(classes).not.toContain(token)
  })

  it.each([
    { legacy: 'default' as const, expected: 'bg-ws-action' },
    { legacy: 'outline' as const, expected: 'border-ws-line-2' },
    { legacy: 'ghost' as const, expected: 'bg-transparent' },
    { legacy: 'destructive' as const, expected: 'text-ws-red' },
  ])('legacy $legacy maps to its design variant', ({ legacy, expected }) => {
    const classes = classOf(markup(<Button variant={legacy}>x</Button>))
    expect(classes).toContain(expected)
    expect(classes).not.toContain('bg-ws-red')
  })

  it('the legacy wrapper maps link to quiet and passes the new variants through', () => {
    expect(classOf(markup(<LegacyButton variant="link">x</LegacyButton>))).toContain('bg-transparent')
    expect(classOf(markup(<LegacyButton variant="danger">x</LegacyButton>))).toContain('bg-ws-red')
  })

  it('every variant uses the workspace base and the Franken base class', () => {
    for (const variant of ['primary', 'secondary', 'quiet', 'danger-quiet', 'danger'] as const) {
      const classes = classOf(markup(<Button variant={variant}>x</Button>))
      expect(classes).toContain('ws-btn')
      expect(classes).toContain('rounded-lg')
      expect(classes).toContain('font-semibold')
      expect(classes.some((c) => c.startsWith('focus-visible:'))).toBe(false)
    }
  })
})

describe('Button sizes', () => {
  it.each([
    { name: 'sm is 32 px and 44 px on touch', props: { size: 'sm' as const }, has: ['h-8', 'min-h-8', 'px-2.5', 'text-[13px]', 'uk-btn-sm', 'touch:h-11', 'touch:min-h-11'], hasNot: ['h-9'] },
    { name: 'md (default) is 36 px, height set so Franken 40 px loses', props: {}, has: ['h-9', 'min-h-9', 'px-3', 'text-sm', 'touch:h-11', 'touch:min-h-11'], hasNot: ['h-8', 'uk-btn-sm'] },
    { name: 'block is 48 px full width', props: { block: true }, has: ['w-full', 'h-12', 'min-h-12', 'touch:h-12', 'touch:min-h-12'], hasNot: ['h-9', 'min-h-9', 'h-8'] },
    { name: 'icon is a 36 px square, 44 px on touch', props: { size: 'icon' as const }, has: ['size-9', 'px-0', 'touch:size-11'] },
    { name: 'icon-lg is a 44 px square', props: { size: 'icon-lg' as const }, has: ['size-11', 'touch:size-11'] },
  ])('$name', ({ props, has, hasNot = [] }) => {
    const classes = classOf(markup(<Button {...props}>x</Button>))
    for (const token of has) expect(classes).toContain(token)
    for (const token of hasNot) expect(classes).not.toContain(token)
  })

  it('press uses scale .97 in 100 ms, with reduced motion turning the scale off', () => {
    const classes = classOf(markup(<Button>x</Button>))
    expect(classes).toContain('active:scale-[0.97]')
    expect(classes).toContain('motion-reduce:active:scale-100')
    expect(classes.join(' ')).toContain('transform_100ms')
    expect(classes.join(' ')).toContain('filter_120ms')
  })
})

describe('Button keyboard hint and icon', () => {
  it('shows the kbd hidden on touch, marked for assistive tech', () => {
    const html = markup(<Button kbd="⌘S">Save</Button>)
    expect(html).toContain('font-mono')
    expect(html).toContain('touch:!hidden')
    expect(html).toContain('aria-hidden="true"')
  })

  it('omits the kbd when none is given', () => {
    expect(markup(<Button>Save</Button>)).not.toContain('<kbd')
  })

  it('renders a leading icon at 16 px', () => {
    const html = markup(<Button icon={<span data-testid="icon" />}>Add filter</Button>)
    expect(html).toContain('data-testid="icon"')
    expect(html).toContain('[&amp;_svg]:size-4')
  })
})

describe('Button busy', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(120)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('sets aria-busy and aria-disabled, shows the spinner and the busy label, never the disabled attribute', () => {
    render(<Button busy busyLabel="Saving…">Save changes</Button>)
    const button = screen.getByRole('button', { name: 'Saving…' })
    expect(button.getAttribute('aria-busy')).toBe('true')
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect((button as HTMLButtonElement).disabled).toBe(false)
    expect(button.querySelector('.animate-spin')).not.toBeNull()
  })

  it('stays focusable while busy', () => {
    render(<Button busy>Save</Button>)
    const button = screen.getByRole('button')
    button.focus()
    expect(document.activeElement).toBe(button)
  })

  it('busy is not faded: no disabled attribute, so no 45 % fade', () => {
    const html = markup(<Button busy>x</Button>)
    expect(html).not.toContain('disabled=""')
    const classes = classOf(html)
    expect(classes).toContain('bg-ws-action-busy')
    expect(classes).toContain('text-ws-paper')
  })

  it('keeps the idle width as min-width while busy', () => {
    const { rerender } = render(<Button>Save changes</Button>)
    rerender(<Button busy busyLabel="Saving…">Save changes</Button>)
    expect(screen.getByRole('button').style.minWidth).toBe('120px')
    rerender(<Button>Save changes</Button>)
    expect(screen.getByRole('button').style.minWidth).toBe('')
  })

  it('ignores a double click while busy', () => {
    const onClick = vi.fn()
    render(<Button busy onClick={onClick}>Save</Button>)
    const button = screen.getByRole('button')
    fireEvent.click(button)
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('announces the busy label politely, outside the button name', () => {
    render(<Button busy busyLabel="Saving…">Save changes</Button>)
    expect(screen.getByRole('status').textContent).toContain('Saving…')
    expect(screen.getByRole('status').getAttribute('aria-live')).toBe('polite')
  })

  it('primary and secondary take the busy fill; quiet and danger keep their look', () => {
    expect(classOf(markup(<Button busy>x</Button>))).toContain('bg-ws-action-busy')
    expect(classOf(markup(<Button variant="secondary" busy>x</Button>))).toContain('bg-ws-action-busy')
    expect(classOf(markup(<Button variant="quiet" busy>x</Button>))).not.toContain('bg-ws-action-busy')
    expect(classOf(markup(<Button variant="danger-quiet" busy>x</Button>))).not.toContain('bg-ws-action-busy')
  })

  it('a disabled button keeps the 45 % fade (truly impossible actions)', () => {
    const html = markup(<Button disabled>Go</Button>)
    expect(html).toContain('disabled=""')
    expect(classOf(html).join(' ')).toContain('disabled:opacity-45')
  })

  it('leaves an idle button enabled with no aria-busy', () => {
    const html = markup(<Button>Go</Button>)
    expect(html).not.toContain('aria-busy')
    expect(html).not.toContain('disabled=""')
    expect(html).not.toContain('animate-spin')
  })
})

describe('Button success', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the check and success label for 1.2 s after busy, then returns', () => {
    const { rerender } = render(<Button status="busy" successLabel="Saved">Save</Button>)
    rerender(<Button status="success" successLabel="Saved">Save</Button>)
    const button = screen.getByRole('button')
    expect(button.textContent).toContain('Saved')
    expect(button.querySelector('svg')).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(1199)
    })
    expect(screen.getByRole('button').textContent).toContain('Saved')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getByRole('button').textContent).toContain('Save')
    expect(screen.getByRole('button').querySelector('svg')).toBeNull()
  })

  it('mounted in the success state, shows the success look for 1.2 s, then idle', () => {
    render(<Button status="success" successLabel="Saved">Save</Button>)
    expect(screen.getByRole('button').textContent).toContain('Saved')
    expect(screen.getByRole('button').querySelector('svg')).not.toBeNull()
    act(() => {
      vi.advanceTimersByTime(1199)
    })
    expect(screen.getByRole('button').textContent).toContain('Saved')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(screen.getByRole('button').textContent).toBe('Save')
    expect(screen.getByRole('button').querySelector('svg')).toBeNull()
  })

  it('the default success label is the label', () => {
    const { rerender } = render(<Button status="busy">Save</Button>)
    rerender(<Button status="success">Save</Button>)
    expect(screen.getByRole('button').textContent).toBe('Save')
  })

  it('keeps the busy boolean working', () => {
    render(<Button busy>Save</Button>)
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true')
  })
})

describe('Button refused action', () => {
  it('stays enabled, does not run onClick, and shows the reason as a toast', async () => {
    const onClick = vi.fn()
    const user = userEvent.setup()
    render(<Button refusedReason="Upgrade to add more users" onClick={onClick}>Add user</Button>)
    const button = screen.getByRole('button')
    expect((button as HTMLButtonElement).disabled).toBe(false)
    await user.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(toast.show).toHaveBeenCalledWith({ message: 'Upgrade to add more users' })
  })

  it('calls onRefused instead of the toast when given', async () => {
    const onRefused = vi.fn()
    const user = userEvent.setup()
    render(<Button refusedReason="Locked" onRefused={onRefused}>Change plan</Button>)
    await user.click(screen.getByRole('button'))
    expect(onRefused).toHaveBeenCalledWith('Locked')
  })
})

describe('Button keyboard', () => {
  it.each([
    { key: '{Enter}', name: 'Enter' },
    { key: ' ', name: 'Space' },
  ])('$name presses it', async ({ key }) => {
    const onClick = vi.fn()
    const user = userEvent.setup()
    render(<Button onClick={onClick}>Save</Button>)
    screen.getByRole('button').focus()
    await user.keyboard(key)
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('Button accessible name', () => {
  it('warns in dev when an icon-only button has no aria-label', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    markup(<Button size="icon" />)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('aria-label'))
    warn.mockRestore()
  })
})
