// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Toaster, toast } from './toast'

beforeEach(() => {
  vi.useFakeTimers()
  render(<Toaster />)
})

afterEach(() => {
  act(() => vi.runOnlyPendingTimers())
  cleanup()
  vi.useRealTimers()
})

describe('toast', () => {
  it('announces a message politely without moving focus', () => {
    act(() => toast.show({ message: 'S-0429 moved to Paid.' }))
    const bar = screen.getByRole('status')
    expect(bar.textContent).toContain('S-0429 moved to Paid.')
    expect(bar.contains(document.activeElement)).toBe(false)
    expect(screen.queryByRole('button', { name: /undo/i })).toBeNull()
  })

  it.each([
    { name: 'without undo lasts 3.2 s', undo: false, at: 3199, gone: false },
    { name: 'without undo is gone at 3.2 s', undo: false, at: 3200, gone: true },
    { name: 'with undo lasts 6 s', undo: true, at: 5999, gone: false },
    { name: 'with undo is gone at 6 s', undo: true, at: 6000, gone: true },
  ])('$name', ({ undo, at, gone }) => {
    act(() => toast.show({ message: 'Saved.', undo: undo ? () => {} : undefined }))
    act(() => vi.advanceTimersByTime(at))
    expect(screen.queryByRole('status') === null).toBe(gone)
  })

  it('a till toast has no countdown, 13 px text and no shadow, and sits above the sale bar', () => {
    act(() => toast.show({ message: 'Added Milk fresh 500 ml', tillSurface: 'sale' }))
    const bar = screen.getByRole('status')
    expect(bar.querySelector('.ws-toast-count')).toBeNull()
    expect(bar.className).toContain('text-[13px]')
    expect(bar.className).not.toContain('shadow-')
    expect(bar.className).toContain('bottom-[76px]')
  })

  it('a till toast raised for the scan sheet sits above its footer', () => {
    act(() => toast.show({ message: 'No item with barcode 6119999999999', tillSurface: 'scan' }))
    expect(screen.getByRole('status').className).toContain('bottom-[136px]')
  })

  it('a till step toast with no sale bar sits 20 px from the bottom', () => {
    act(() => toast.show({ message: 'Pay-out of KES 500 recorded. Open the drawer.', tillSurface: 'step' }))
    const bar = screen.getByRole('status')
    expect(bar.className).toContain('bottom-5')
    expect(bar.className).not.toContain('bottom-[76px]')
  })

  it('other toasts keep the countdown, the shadow and the default placement', () => {
    act(() => toast.show({ message: 'Saved.' }))
    const bar = screen.getByRole('status')
    expect(bar.querySelector('.ws-toast-count')).not.toBeNull()
    expect(bar.className).toContain('shadow-')
    expect(bar.className).not.toContain('text-[13px]')
  })

  it('a till toast still clears on its own timer, with no countdown bar', () => {
    act(() => toast.show({ message: 'Added.', durationMs: 1600, tillSurface: 'sale' }))
    act(() => vi.advanceTimersByTime(1599))
    expect(screen.getByRole('status')).toBeTruthy()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('shows one at a time: a new toast replaces the current one', () => {
    act(() => toast.show({ message: 'First.' }))
    act(() => toast.show({ message: 'Second.' }))
    expect(screen.getAllByRole('status')).toHaveLength(1)
    expect(screen.getByRole('status').textContent).toContain('Second.')
  })

  it('pauses the timer while the pointer is over it', () => {
    act(() => toast.show({ message: 'Saved.' }))
    const bar = screen.getByRole('status')
    act(() => vi.advanceTimersByTime(1000))
    fireEvent.mouseEnter(bar)
    act(() => vi.advanceTimersByTime(10000))
    expect(screen.getByRole('status')).toBeTruthy()
    fireEvent.mouseLeave(bar)
    act(() => vi.advanceTimersByTime(2199))
    expect(screen.getByRole('status')).toBeTruthy()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('Undo runs the action and closes the toast', () => {
    const undo = vi.fn()
    act(() => toast.show({ message: 'Phone changed.', undo }))
    fireEvent.click(screen.getByRole('button', { name: /Undo/ }))
    expect(undo).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('status')).toBeNull()
  })

  it.each([
    { name: 'Ctrl+Z on the page runs undo', target: 'body', key: { ctrlKey: true }, runs: true },
    { name: 'Cmd+Z on the page runs undo', target: 'body', key: { metaKey: true }, runs: true },
    { name: 'Ctrl+Z inside a field stays with the field', target: 'input', key: { ctrlKey: true }, runs: false },
  ])('$name', ({ target, key, runs }) => {
    const undo = vi.fn()
    act(() => toast.show({ message: 'Phone changed.', undo }))
    const field = document.createElement('input')
    document.body.appendChild(field)
    fireEvent.keyDown(target === 'input' ? field : document.body, { key: 'z', ...key })
    expect(undo).toHaveBeenCalledTimes(runs ? 1 : 0)
    field.remove()
  })
})
