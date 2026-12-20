// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach } from 'vitest'
import { describe, expect, it } from 'vitest'
import { useRegisterScreen, useRegisterScreenShown } from './register-chrome'

describe('register screen chrome', () => {
  afterEach(cleanup)
  it.each([
    ['a register manifest is on screen', true],
    ['a list or other layout is on screen', false],
  ])('the shell follows the layout the renderer resolved when %s', (_name, isRegister) => {
    const { result, unmount } = renderHook(() => {
      useRegisterScreen(isRegister)
      return useRegisterScreenShown()
    })
    expect(result.current).toBe(isRegister)
    unmount()
  })

  it('drops the chrome again when the register screen is left', () => {
    const { result, rerender, unmount } = renderHook(({ isRegister }) => {
      useRegisterScreen(isRegister)
      return useRegisterScreenShown()
    }, { initialProps: { isRegister: true } })
    expect(result.current).toBe(true)
    rerender({ isRegister: false })
    expect(result.current).toBe(false)
    unmount()
  })

  it('clears on unmount so a later screen starts with the chrome', () => {
    const register = renderHook(() => useRegisterScreen(true))
    register.unmount()
    const shell = renderHook(() => useRegisterScreenShown())
    expect(shell.result.current).toBe(false)
    shell.unmount()
  })
})
