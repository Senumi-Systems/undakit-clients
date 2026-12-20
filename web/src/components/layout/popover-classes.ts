/** Shared look for the top-bar popovers (workspace, account, notifications). Panels are fixed at the root so no header stacking context clips them. */
export const POPOVER =
  'fixed z-[60] flex flex-col overflow-auto rounded-ws-card border border-ws-line bg-ws-paper shadow-[0_18px_48px_var(--ws-shade-3)] animate-[ws-in_140ms_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none max-tablet:left-2 max-tablet:right-2 max-tablet:bottom-[72px] max-tablet:top-auto max-tablet:w-auto max-tablet:max-h-[78%]'

export const MENU_ITEM =
  'flex w-full items-center gap-2.5 min-h-10 touch:min-h-12 px-2.5 rounded-lg text-sm text-ws-ink text-left hover:bg-ws-surface-2'

export const DIVIDER = 'h-px bg-ws-line my-1.5 -mx-2'
