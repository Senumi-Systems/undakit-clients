import type { IframeHTMLAttributes } from 'react'

/** Renders preview content in an isolated, script-free document. */
export function SandboxedPreview({ title, html, className }: Pick<IframeHTMLAttributes<HTMLIFrameElement>, 'title' | 'className'> & { html: string }) {
  return <iframe title={title} sandbox="" srcDoc={html} className={className} />
}
