// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { LoginError, LoginForm, MagicLinkSentNotice, SignInProviderLinks } from './login-form'
import { useAuthStore } from '@/lib/auth-store'

describe('LoginForm', () => {
  afterEach(() => { cleanup(); useAuthStore.setState({ providers: [], magicLinkEnabled: false }) })

  it('always renders local sign-in with no heading of its own (the page supplies it)', () => {
    const markup = renderToStaticMarkup(<LoginForm />)
    expect(markup).not.toContain('<h1')
    expect(markup).toContain('for="email"')
    expect(markup).toContain('for="password"')
    expect(markup).toContain('autoComplete="current-password"')
    expect(markup).not.toContain('Email me a sign-in link')
    expect(markup).not.toContain('Undakit Cloud')
  })
})

describe('LoginForm magic-link option', () => {
  afterEach(() => { cleanup(); useAuthStore.setState({ providers: [], magicLinkEnabled: false }) })

  it.each([
    [true, true],
    [false, false],
  ])('offers the link only when discovery says magic_link is %s', (enabled, offered) => {
    useAuthStore.setState({ magicLinkEnabled: enabled, providers: [{ name: 'password', label: 'Email & Password', status: 'supported' }] })
    render(<LoginForm />)
    expect(screen.queryByRole('button', { name: 'Email me a sign-in link' }) !== null).toBe(offered)
  })
})

describe('LoginForm wrong password', () => {
  afterEach(() => { cleanup(); useAuthStore.setState({ providers: [], magicLinkEnabled: false, error: null }) })

  it('points owners who signed up on Assistant to their Assistant account', () => {
    useAuthStore.setState({ error: 'Invalid email or password', providers: [{ name: 'password', label: 'Email & Password', status: 'supported' }] })
    render(<LoginForm />)
    expect(screen.getByRole('alert').textContent).toContain('If you signed up on Assistant, sign in with your Assistant account below.')
  })
})

describe('login form pieces', () => {
  it('announces the magic-link confirmation politely', () => {
    const markup = renderToStaticMarkup(<MagicLinkSentNotice email="amina@duka.co.ke" onReset={() => {}} />)
    expect(markup).toContain('role="status"')
    expect(markup).toContain('Check your inbox')
    expect(markup).toContain('amina@duka.co.ke')
    expect(markup).toContain('Use another email')
  })

  it('renders an announced error region the inputs can reference', () => {
    const markup = renderToStaticMarkup(<LoginError message="We couldn’t connect to your workspace." />)
    expect(markup).toContain('id="login-error"')
    expect(markup).toContain('role="alert"')
  })

  it('offers verification resend only when asked', () => {
    expect(renderToStaticMarkup(<LoginError message="Verify your email" />)).not.toContain('Resend')
    expect(renderToStaticMarkup(<LoginError message="Verify your email" onResendVerification={() => {}} />)).toContain('Resend verification email')
  })

  it('renders nothing without external providers', () => {
    expect(renderToStaticMarkup(<SignInProviderLinks links={[]} />)).toBe('')
  })

  it('links the Cloud sign-in under the form', () => {
    const markup = renderToStaticMarkup(<SignInProviderLinks links={[{ id: 'undakit_cloud', label: 'Log in with Undakit Cloud', href: 'https://cloud.undakit.app/login' }]} />)
    expect(markup).toContain('href="https://cloud.undakit.app/login"')
  })
})
