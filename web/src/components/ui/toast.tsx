import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'

export interface ToastInput {
  message: string
  undo?: () => void
  /** Auto-hide time in ms. Default 3.2 s, or 6 s with undo. The till uses 1.6 s and 3 s. */
  durationMs?: number
  /**
   * Till feedback, drawn as the till boards draw it: 13 px, no shadow, no countdown. 'sale' sits above the
   * sale bar; 'scan' sits above the camera sheet's footer so it never covers Done; 'step' sits 20 px from the
   * bottom on a till step with no sale bar (cash in or out, close, refund). Other toasts omit it.
   */
  tillSurface?: 'sale' | 'scan' | 'step'
}

/**
 * Till toast timings, owner ruling 2026-11-18: finder feedback clears in 1.6 s, confirmations in 3 s, as the
 * boards draw them. Other Studio toasts keep the default. Pass as `duration`.
 */
export const TILL_FINDER_TOAST_MS = 1600
export const TILL_CONFIRM_TOAST_MS = 3000

interface ToastItem extends ToastInput {
  id: number
}

// One toast at a time: a new one replaces the current one. Undo keeps it up for 6 s, otherwise 3.2 s.
let current: ToastItem | null = null
let nextId = 0
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function dismissCurrent(id: number) {
  if (current?.id !== id) return
  current = null
  emit()
}

// Call toast.show({ message }) after a save or move. Past tense and specific: "S-0429 moved to Paid."
export const toast = {
  show(input: ToastInput) {
    nextId += 1
    current = { ...input, id: nextId }
    emit()
  },
}

const toastDuration = (item: ToastItem) => item.durationMs ?? (item.undo ? 6000 : 3200)

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
}

// Mount once in the layout. The bar never takes focus: role="status" reads it without moving the cursor.
export function Toaster() {
  const item = useSyncExternalStore(subscribe, () => current, () => null)
  if (!item) return null
  return <ToastBar key={item.id} item={item} />
}

const TILL_PLACEMENT = { sale: 'bottom-[76px] tablet:bottom-5', scan: 'bottom-[136px]', step: 'bottom-5' } as const

function ToastBar({ item }: { item: ToastItem }) {
  const till = item.tillSurface !== undefined
  const [paused, setPaused] = useState(false)
  const remaining = useRef(toastDuration(item))
  const startedAt = useRef(0)
  const dismiss = () => dismissCurrent(item.id)

  // The timer and the countdown bar pause together while the pointer is over the bar or focus is inside it.
  useEffect(() => {
    if (paused) return
    startedAt.current = Date.now()
    const timer = window.setTimeout(() => dismissCurrent(item.id), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current -= Date.now() - startedAt.current
    }
  }, [paused, item.id])

  useEffect(() => {
    if (!item.undo) return
    const undo = item.undo
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || isTyping(event.target)) return
      event.preventDefault()
      undo()
      dismissCurrent(item.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [item])

  return (
    <div
      role="status"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false) }}
      className={cn(
        'fixed left-1/2 z-[60] flex -translate-x-1/2 items-center gap-3 overflow-hidden rounded-[10px] bg-ws-ink text-ws-paper',
        till
          ? cn('px-3.5 py-2 text-[13px]', TILL_PLACEMENT[item.tillSurface ?? 'sale'])
          : 'py-2 pr-2 pl-3.5 text-sm shadow-[0_12px_28px_var(--ws-shade-3)] bottom-[calc(var(--undakit-mobile-bottom-bar-height,0px)+12px)] tablet:bottom-5',
        'animate-[ws-up_160ms_cubic-bezier(.23,1,.32,1)]',
      )}
    >
      <span className="whitespace-nowrap">{item.message}</span>
      {item.undo && (
        <button
          type="button"
          onClick={() => { item.undo?.(); dismiss() }}
          className="inline-flex h-[30px] items-center gap-2 rounded-md bg-ws-paper/35 px-2.5 text-[13px] font-bold text-ws-paper"
        >
          Undo <span aria-hidden="true" className="font-medium opacity-70">Ctrl Z</span>
        </button>
      )}
      {!till && (
        <span
          aria-hidden="true"
          className="ws-toast-count absolute inset-x-0 bottom-0 h-0.5 bg-ws-paper/60"
          style={{ animationDuration: `${toastDuration(item)}ms`, animationPlayState: paused ? 'paused' : 'running' }}
          onAnimationEnd={dismiss}
        />
      )}
    </div>
  )
}
