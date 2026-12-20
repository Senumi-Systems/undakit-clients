/**
 * Stands in for RootLayout's `data-app-root` at a given CSS width, so split-view tests can set the app width.
 * Call `clearAppRoots()` in afterEach.
 */
export function stubAppWidth(width: number): void {
  clearAppRoots()
  const root = document.createElement('div')
  root.setAttribute('data-app-root', '')
  Object.defineProperty(root, 'clientWidth', { value: width, configurable: true })
  document.body.appendChild(root)
}

export function clearAppRoots(): void {
  document.querySelectorAll('[data-app-root]').forEach((node) => node.remove())
}
